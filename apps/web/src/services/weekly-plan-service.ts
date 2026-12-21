import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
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
  };
}

function isForeignKeyError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003"
  );
}

export async function getWeeklyPlan(userId: string, weekStart: string) {
  const plan = await prisma.weeklyPlan.findUnique({
    where: {
      userId_weekStart: {
        userId,
        weekStart: weekStartToDate(weekStart),
      },
    },
    select: weeklyPlanSelect,
  });

  return plan ? withCookedMeals(userId, serializeWeeklyPlan(plan)) : null;
}

/** Mark cooked meals by day, slot, and recipe, since saving a plan gives its meals new IDs. */
async function withCookedMeals(userId: string, plan: ReturnType<typeof serializeWeeklyPlan>) {
  const weekStart = weekStartToDate(plan.weekStart);
  const dateForDay = (dayOffset: number) => new Date(weekStart.getTime() + dayOffset * 24 * 60 * 60 * 1000);
  const cookedMeals = await prisma.cookedMeal.findMany({
    where: { userId, plannedDate: { gte: weekStart, lte: dateForDay(6) } },
    orderBy: { cookedAt: "asc" },
    select: { id: true, recipeId: true, plannedDate: true, mealSlot: true },
  });

  return {
    ...plan,
    meals: plan.meals.map((meal) => {
      const date = dateForDay(meal.dayOffset).getTime();
      const index = cookedMeals.findIndex((cooked) => cooked.recipeId === meal.recipeId &&
        cooked.mealSlot === meal.mealSlot && cooked.plannedDate?.getTime() === date);
      const [cookedMeal] = index === -1 ? [] : cookedMeals.splice(index, 1);
      return { ...meal, cookedMealId: cookedMeal?.id ?? null };
    }),
  };
}

export async function saveWeeklyPlan(
  userId: string,
  weekStart: string,
  input: WeeklyPlanInput,
) {
  const weekStartDate = weekStartToDate(weekStart);
  const recipeIds = [...new Set(input.meals.map(({ recipeId }) => recipeId))];

  try {
    const plan = await prisma.$transaction(async (transaction) => {
      if (recipeIds.length > 0) {
        const recipeCount = await transaction.recipe.count({
          where: {
            userId,
            id: {
              in: recipeIds,
            },
          },
        });

        if (recipeCount !== recipeIds.length) {
          throw new WeeklyPlanReferenceError();
        }
      }

      // A recipe whose servings were cleared can no longer be scaled, so its planned
      // servings are dropped instead of failing the whole week.
      const scaledRecipeIds = [...new Set(input.meals
        .filter((meal) => meal.plannedServings != null)
        .map((meal) => meal.recipeId))];
      const scalableRecipeIds = new Set(scaledRecipeIds.length > 0
        ? (await transaction.recipe.findMany({
          where: { userId, id: { in: scaledRecipeIds }, servings: { not: null } },
          select: { id: true },
        })).map(({ id }) => id)
        : []);
      const meals = input.meals.map((meal) =>
        meal.plannedServings != null && !scalableRecipeIds.has(meal.recipeId)
          ? { ...meal, plannedServings: null }
          : meal);

      let savedPlan: { id: string };
      if (input.expectedRevision === null) {
        savedPlan = await transaction.weeklyPlan.create({
          data: { userId, weekStart: weekStartDate },
          select: { id: true },
        });
      } else {
        const updated = await transaction.weeklyPlan.updateMany({
          where: { userId, weekStart: weekStartDate, revision: input.expectedRevision },
          data: { revision: { increment: 1 }, updatedAt: new Date() },
        });
        if (updated.count !== 1) {
          throw new WeeklyPlanRevisionConflictError();
        }
        savedPlan = await transaction.weeklyPlan.findUniqueOrThrow({
          where: { userId_weekStart: { userId, weekStart: weekStartDate } },
          select: { id: true },
        });
      }

      await transaction.plannedMeal.deleteMany({
        where: {
          weeklyPlanId: savedPlan.id,
        },
      });

      if (meals.length > 0) {
        await transaction.plannedMeal.createMany({
          data: meals.map((meal) => ({
            weeklyPlanId: savedPlan.id,
            ...meal,
          })),
        });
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
