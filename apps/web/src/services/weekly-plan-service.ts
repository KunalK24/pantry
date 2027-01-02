import { Prisma } from "@/generated/prisma/client";
import { assertContentAllowed, foodContent } from "@/lib/content-filter";
import { isMealSlot } from "@/lib/meal-slots";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";
import {
  formatWeekStart,
  type WeeklyPlanInput,
  weekStartToDate,
} from "@/schemas/weekly-plan";

const weeklyPlanSelect = {
  id: true,
  weekStart: true,
  revision: true,
  updatedAt: true,
  meals: {
    where: { recipe: notHeld },
    orderBy: [{ dayOffset: "asc" }, { position: "asc" }],
    select: {
      id: true,
      recipeId: true,
      dayOffset: true,
      position: true,
      mealSlot: true,
      plannedServings: true,
    },
  },
  simpleMeals: {
    orderBy: [{ dayOffset: "asc" }, { position: "asc" }],
    select: {
      id: true,
      dayOffset: true,
      mealSlot: true,
      name: true,
      ingredients: true,
      cookedMeal: { select: { id: true } },
    },
  },
} satisfies Prisma.WeeklyPlanSelect;

type WeeklyPlanRecord = Prisma.WeeklyPlanGetPayload<{
  select: typeof weeklyPlanSelect;
}>;

export class WeeklyPlanReferenceError extends Error {
  constructor() {
    super("Weekly plan references an unknown recipe");
    this.name = "WeeklyPlanReferenceError";
  }
}

export class WeeklyPlanRevisionConflictError extends Error {
  constructor() {
    super("Weekly plan changed since it was loaded");
    this.name = "WeeklyPlanRevisionConflictError";
  }
}

function serializeWeeklyPlan(plan: WeeklyPlanRecord) {
  return {
    ...plan,
    weekStart: formatWeekStart(plan.weekStart),
    simpleMeals: plan.simpleMeals.map(({ cookedMeal, mealSlot, ...meal }) => ({
      ...meal,
      mealSlot: isMealSlot(mealSlot) ? mealSlot : null,
      cookedMealId: cookedMeal?.id ?? null,
    })),
  };
}

function isForeignKeyError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003"
  );
}

export async function getWeeklyPlan(userId: string, weekStart: string) {
  const weekStartDate = weekStartToDate(weekStart);
  const [plan, cookedMeals] = await Promise.all([
    prisma.weeklyPlan.findUnique({
      where: {
        userId_weekStart: {
          userId,
          weekStart: weekStartDate,
        },
      },
      select: weeklyPlanSelect,
    }),
    prisma.cookedMeal.findMany({
      where: { userId, plannedDate: { gte: weekStartDate, lte: dateForDay(weekStartDate, 6) } },
      orderBy: { cookedAt: "asc" },
      select: cookedMealSelect,
    }),
  ]);

  return plan ? withCookedMeals(serializeWeeklyPlan(plan), cookedMeals) : null;
}

const cookedMealSelect = { id: true, recipeId: true, plannedDate: true, mealSlot: true } satisfies Prisma.CookedMealSelect;

function dateForDay(weekStart: Date, dayOffset: number) {
  return new Date(weekStart.getTime() + dayOffset * 24 * 60 * 60 * 1000);
}

/** Mark cooked meals by day, slot, and recipe, since saving a plan gives its meals new IDs. */
function withCookedMeals(
  plan: ReturnType<typeof serializeWeeklyPlan>,
  cookedMeals: Prisma.CookedMealGetPayload<{ select: typeof cookedMealSelect }>[],
) {
  const weekStart = weekStartToDate(plan.weekStart);

  return {
    ...plan,
    meals: plan.meals.map((meal) => {
      const date = dateForDay(weekStart, meal.dayOffset).getTime();
      const index = cookedMeals.findIndex((cooked) => cooked.recipeId === meal.recipeId &&
        cooked.mealSlot === meal.mealSlot && cooked.plannedDate?.getTime() === date);
      const [cookedMeal] = index === -1 ? [] : cookedMeals.splice(index, 1);
      return { ...meal, cookedMealId: cookedMeal?.id ?? null };
    }),
  };
}

const simpleMealContent = (meals: { name: string; ingredients: string[] }[]) =>
  meals.flatMap(({ name, ingredients }) => [name, ...ingredients].flatMap((text) => foodContent({ name: text })));

/** Changes the week's simple meals in place, so one that is done stays done. */
async function saveSimpleMeals(
  transaction: Prisma.TransactionClient,
  weeklyPlanId: string,
  meals: NonNullable<WeeklyPlanInput["simpleMeals"]>,
) {
  await transaction.simpleMeal.deleteMany({ where: { weeklyPlanId, id: { notIn: meals.map(({ id }) => id) } } });
  const saved = new Map((await transaction.simpleMeal.findMany({ where: { weeklyPlanId } })).map((meal) => [meal.id, meal]));
  const added: Prisma.SimpleMealCreateManyInput[] = [];
  for (const [position, { id, ...details }] of meals.entries()) {
    const data = { ...details, position };
    const previous = saved.get(id);
    if (!previous) {
      added.push({ id, weeklyPlanId, ...data });
    } else if (previous.name !== data.name || previous.dayOffset !== data.dayOffset || previous.mealSlot !== data.mealSlot ||
      previous.position !== position || JSON.stringify(previous.ingredients) !== JSON.stringify(data.ingredients)) {
      await transaction.simpleMeal.update({ where: { id, weeklyPlanId }, data });
    }
  }
  if (added.length > 0) {
    await transaction.simpleMeal.createMany({ data: added });
  }
}

export async function saveWeeklyPlan(
  userId: string,
  weekStart: string,
  input: WeeklyPlanInput,
) {
  const weekStartDate = weekStartToDate(weekStart);
  const { simpleMeals } = input;
  if (simpleMeals) {
    await assertContentAllowed(simpleMealContent(simpleMeals), async () => simpleMealContent(await prisma.simpleMeal.findMany({
      where: { weeklyPlan: { userId, weekStart: weekStartDate } },
      select: { name: true, ingredients: true },
    })));
  }
  const recipeIds = [...new Set(input.meals.map(({ recipeId }) => recipeId))];

  try {
    const recipes = recipeIds.length > 0
      ? await prisma.recipe.findMany({
        where: { userId, id: { in: recipeIds } },
        select: { id: true, servings: true },
      })
      : [];
    if (recipes.length !== recipeIds.length) {
      throw new WeeklyPlanReferenceError();
    }

    // A recipe whose servings were cleared can no longer be scaled, so its planned
    // servings are dropped instead of failing the whole week.
    const scalableRecipeIds = new Set(recipes.filter(({ servings }) => servings !== null).map(({ id }) => id));
    const meals = input.meals.map((meal) =>
      meal.plannedServings != null && !scalableRecipeIds.has(meal.recipeId)
        ? { ...meal, plannedServings: null }
        : meal);

    const plan = await prisma.$transaction(async (transaction) => {
      let savedPlan: { id: string };
      if (input.expectedRevision === null) {
        savedPlan = await transaction.weeklyPlan.create({
          data: { userId, weekStart: weekStartDate },
          select: { id: true },
        });
      } else {
        const [updated] = await transaction.weeklyPlan.updateManyAndReturn({
          where: { userId, weekStart: weekStartDate, revision: input.expectedRevision },
          data: { revision: { increment: 1 }, updatedAt: new Date() },
          select: { id: true },
        });
        if (!updated) {
          throw new WeeklyPlanRevisionConflictError();
        }
        savedPlan = updated;
        await transaction.plannedMeal.deleteMany({
          where: {
            weeklyPlanId: savedPlan.id,
          },
        });
      }

      if (meals.length > 0) {
        await transaction.plannedMeal.createMany({
          data: meals.map((meal) => ({
            weeklyPlanId: savedPlan.id,
            ...meal,
          })),
        });
      }

      if (simpleMeals) {
        await saveSimpleMeals(transaction, savedPlan.id, simpleMeals);
      }

      return transaction.weeklyPlan.findUniqueOrThrow({
        where: {
          id: savedPlan.id,
        },
        select: weeklyPlanSelect,
      });
    });

    return serializeWeeklyPlan(plan);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new WeeklyPlanRevisionConflictError();
    }
    if (isForeignKeyError(error)) {
      throw new WeeklyPlanReferenceError();
    }

    throw error;
  }
}
