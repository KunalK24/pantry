import { randomUUID } from "node:crypto";

import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { calculateCookingPreview, isValidRemainingAmount, isZeroQuantity, restorePantryAmount } from "@/lib/cooking";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { groceryRecipeMultipliers } from "@/lib/grocery-serving-multipliers";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";
import { simpleMealRecipe } from "@/lib/simple-meal";
import type { CookedMealInput, CookPreviewQuery } from "@/schemas/cooked-meal";
import { formatWeekStart } from "@/schemas/weekly-plan";
import { listPantryItems } from "@/services/pantry-item-service";
import { getRecipeById, RecipeNotFoundError } from "@/services/recipe-service";
import { getStapleNames } from "@/services/staple-service";
import { getWeeklyPlan } from "@/services/weekly-plan-service";

export class SimpleMealNotFoundError extends Error {}
export class CookedMealNotFoundError extends Error {}
export class CookedMealInvalidAmountError extends Error {}
export class CookedMealPantryChangedError extends Error {}
export class CookedMealAlreadyCookedError extends Error {}

const DAY_MS = 24 * 60 * 60 * 1000;

const pantrySnapshotSchema = z.object({
  id: z.string(),
  name: z.string(),
  normalizedName: z.string(),
  quantity: z.string().nullable(),
  unit: z.string().nullable(),
  brand: z.string().nullable(),
  modifiers: z.array(z.string()),
  packageQuantity: z.string().nullable(),
  packageUnit: z.string().nullable(),
  location: z.string().nullable(),
  expiresOn: z.string().nullable(),
  createdAt: z.string(),
});

const pantryChangesSchema = z.array(z.object({
  before: pantrySnapshotSchema,
  /** Null when the item was used up and removed. */
  after: z.object({ quantity: z.string(), unit: z.string().nullable() }).nullable(),
}));

type PantryChanges = z.infer<typeof pantryChangesSchema>;

/** Split a calendar date into its week's Monday and the day's offset from it. */
function planDay(date: string) {
  const plannedDate = new Date(`${date}T00:00:00.000Z`);
  const dayOffset = (plannedDate.getUTCDay() + 6) % 7;
  return { plannedDate, dayOffset, weekStart: new Date(plannedDate.getTime() - dayOffset * DAY_MS) };
}

async function findUncookedMeal(userId: string, recipeId: string, date: string) {
  const { dayOffset, weekStart } = planDay(date);
  const plan = await getWeeklyPlan(userId, formatWeekStart(weekStart));
  return plan?.meals.find((meal) =>
    meal.recipeId === recipeId && meal.dayOffset === dayOffset && meal.cookedMealId === null);
}

export async function getCookingPreview(userId: string, recipeId: string, query: CookPreviewQuery) {
  const { date } = query;
  const [recipe, pantryItems, staples, plannedMeal] = await Promise.all([
    getRecipeById(userId, recipeId),
    listPantryItems(userId),
    getStapleNames(userId),
    date ? findUncookedMeal(userId, recipeId, date) : undefined,
  ]);
  const servings = recipe.servings ? query.servings ?? plannedMeal?.plannedServings ?? recipe.servings : null;
  const multiplier = groceryRecipeMultipliers([{ recipeId, plannedServings: servings }], [recipe]).get(recipeId)!;

  return {
    // Sent back when the meal is recorded, so that retrying cannot use up stock twice.
    cookedMealId: randomUUID(),
    recipeId,
    servings,
    plannedMeal: date && plannedMeal ? { date, mealSlot: plannedMeal.mealSlot } : null,
    ...calculateCookingPreview(recipe, pantryItems, multiplier, staples),
  };
}

export async function getSimpleMealPreview(userId: string, id: string) {
  const [meal, pantryItems, staples] = await Promise.all([
    prisma.simpleMeal.findFirst({ where: { id, weeklyPlan: { userId } }, select: { id: true, name: true, ingredients: true } }),
    listPantryItems(userId),
    getStapleNames(userId),
  ]);
  if (!meal) {
    throw new SimpleMealNotFoundError();
  }

  return {
    cookedMealId: randomUUID(),
    servings: null,
    plannedMeal: null,
    ...calculateCookingPreview(simpleMealRecipe(meal), pantryItems, { numerator: BigInt(1), denominator: BigInt(1) }, staples),
  };
}

/** The day and slot of a simple meal that is still on the plan and not done yet. */
async function findUndoneSimpleMeal(transaction: Prisma.TransactionClient, userId: string, id: string) {
  const meal = await transaction.simpleMeal.findFirst({
    where: { id, weeklyPlan: { userId }, cookedMeal: null },
    select: { dayOffset: true, mealSlot: true, weeklyPlan: { select: { weekStart: true } } },
  });
  if (!meal) {
    throw new CookedMealAlreadyCookedError();
  }
  return { plannedDate: new Date(meal.weeklyPlan.weekStart.getTime() + meal.dayOffset * DAY_MS), mealSlot: meal.mealSlot };
}

/** A planned meal can be cooked once, even if the same recipe is planned twice in one slot. */
async function assertPlannedMealIsUncooked(
  transaction: Prisma.TransactionClient,
  userId: string,
  recipeId: string,
  { date, mealSlot }: NonNullable<CookedMealInput["plannedMeal"]>,
) {
  const { plannedDate, dayOffset, weekStart } = planDay(date);
  const planned = await transaction.plannedMeal.count({
    where: { recipeId, dayOffset, mealSlot, weeklyPlan: { userId, weekStart } },
  });
  const cooked = await transaction.cookedMeal.count({ where: { userId, recipeId, plannedDate, mealSlot } });
  if (cooked >= planned) {
    throw new CookedMealAlreadyCookedError();
  }
}

async function applyPantryChanges(
  transaction: Prisma.TransactionClient,
  userId: string,
  items: CookedMealInput["items"],
): Promise<PantryChanges> {
  const pantryItems = await transaction.pantryItem.findMany({
    where: { userId, id: { in: items.map((item) => item.pantryItemId) } },
  });
  const pantryItemById = new Map(pantryItems.map((item) => [item.id, item]));
  const changes: PantryChanges = [];
  const usedUpIds: string[] = [];

  for (const item of items) {
    const pantryItem = pantryItemById.get(item.pantryItemId);
    if (!pantryItem || pantryItem.unit !== item.expectedUnit ||
      formatIngredientQuantity(pantryItem.quantity, pantryItem.unit) !== formatIngredientQuantity(item.expectedQuantity, pantryItem.unit)) {
      throw new CookedMealPantryChangedError();
    }
    const remaining = { quantity: item.quantity, unit: item.unit || null };
    if (!isValidRemainingAmount(pantryItem, remaining)) {
      throw new CookedMealInvalidAmountError(
        `Enter how much ${pantryItem.name} is left, such as 2 or 1/2. It can't be more than you had.`,
      );
    }

    const isUsedUp = isZeroQuantity(remaining.quantity);
    const after = isUsedUp ? null : {
      quantity: formatIngredientQuantity(remaining.quantity, remaining.unit) ?? remaining.quantity,
      unit: remaining.unit,
    };
    if (after) {
      await transaction.pantryItem.update({ where: { id: pantryItem.id, userId }, data: after });
    } else {
      usedUpIds.push(pantryItem.id);
    }
    changes.push({
      before: pantrySnapshotSchema.parse({
        ...pantryItem,
        expiresOn: pantryItem.expiresOn?.toISOString() ?? null,
        createdAt: pantryItem.createdAt.toISOString(),
      }),
      after,
    });
  }
  if (usedUpIds.length > 0) {
    await transaction.pantryItem.deleteMany({ where: { id: { in: usedUpIds }, userId } });
  }

  return changes;
}

export async function recordCookedMeal(userId: string, input: CookedMealInput) {
  const { recipeId, simpleMealId } = input;
  try {
    const [recipe, repeated] = await Promise.all([
      recipeId ? prisma.recipe.findFirst({ where: { id: recipeId, userId, ...notHeld }, select: { id: true } }) : null,
      prisma.cookedMeal.findFirst({ where: { id: input.id, userId }, select: { id: true } }),
    ]);
    if (recipeId && !recipe) {
      throw new RecipeNotFoundError(recipeId);
    }
    if (repeated) {
      return repeated;
    }

    // A repeat that arrives after this check fails on the meal's ID, which undoes its pantry changes.
    return await prisma.$transaction(async (transaction) => {
      const simpleMeal = simpleMealId ? await findUndoneSimpleMeal(transaction, userId, simpleMealId) : null;
      if (recipeId && input.plannedMeal) {
        await assertPlannedMealIsUncooked(transaction, userId, recipeId, input.plannedMeal);
      }
      const changes = await applyPantryChanges(transaction, userId, input.items);

      return transaction.cookedMeal.create({
        data: {
          id: input.id,
          userId,
          recipeId,
          simpleMealId,
          servings: input.servings,
          plannedDate: simpleMeal?.plannedDate ?? (input.plannedMeal ? planDay(input.plannedMeal.date).plannedDate : null),
          mealSlot: simpleMeal?.mealSlot ?? input.plannedMeal?.mealSlot ?? null,
          changes,
        },
        select: { id: true },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    // The same request, or another change to this pantry, won the race.
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025", "P2034"].includes(error.code)) {
      const repeated = await prisma.cookedMeal.findFirst({ where: { id: input.id, userId }, select: { id: true } });
      if (repeated) {
        return repeated;
      }
      throw new CookedMealPantryChangedError();
    }
    throw error;
  }
}

/** Put back what a cooked meal used. Items changed in a way that cannot be merged are left alone and named. */
export async function undoCookedMeal(userId: string, id: string): Promise<{ unrestoredNames: string[] }> {
  try {
    return await prisma.$transaction(async (transaction) => {
      const cookedMeal = await transaction.cookedMeal.findFirst({
        where: { id, userId },
        select: { changes: true },
      });
      if (!cookedMeal) {
        throw new CookedMealNotFoundError();
      }

      const changes = pantryChangesSchema.parse(cookedMeal.changes);
      const pantryItems = await transaction.pantryItem.findMany({
        where: { userId, id: { in: changes.map(({ before }) => before.id) } },
      });
      const pantryItemById = new Map(pantryItems.map((item) => [item.id, item]));
      const unrestoredNames: string[] = [];
      const removed: Prisma.PantryItemCreateManyInput[] = [];
      for (const { before, after } of changes) {
        const current = pantryItemById.get(before.id);
        if (!after && !current) {
          removed.push({
            ...before,
            userId,
            expiresOn: before.expiresOn ? new Date(before.expiresOn) : null,
            createdAt: new Date(before.createdAt),
          });
          continue;
        }
        const restored = current && after ? restorePantryAmount(current, before, after) : null;
        if (!restored) {
          unrestoredNames.push(before.name);
          continue;
        }
        await transaction.pantryItem.update({ where: { id: before.id, userId }, data: restored });
      }

      if (removed.length > 0) {
        await transaction.pantryItem.createMany({ data: removed });
      }
      await transaction.cookedMeal.delete({ where: { id, userId } });
      return { unrestoredNames };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025", "P2034"].includes(error.code)) {
      throw new CookedMealPantryChangedError();
    }
    throw error;
  }
}
