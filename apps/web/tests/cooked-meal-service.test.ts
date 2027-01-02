import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), repeated: vi.fn(), recipe: vi.fn(), plannedCount: vi.fn(), cookedCount: vi.fn(),
  simpleMeal: vi.fn(),
  createCooked: vi.fn(), deleteCooked: vi.fn(), pantryItems: vi.fn(),
  updatePantry: vi.fn(), deletePantry: vi.fn(), createPantry: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: mocks.transaction,
  recipe: { findFirst: mocks.recipe },
  cookedMeal: { findFirst: mocks.repeated },
} }));

import { Prisma } from "@/generated/prisma/client";
import { cookedMealInputSchema } from "@/schemas/cooked-meal";
import {
  CookedMealAlreadyCookedError,
  CookedMealInvalidAmountError,
  CookedMealNotFoundError,
  CookedMealPantryChangedError,
  recordCookedMeal,
  undoCookedMeal,
} from "@/services/cooked-meal-service";
import { RecipeNotFoundError } from "@/services/recipe-service";

const userId = "user-1";
const recipeId = "cm12345678901234567890123";
const id = "27fd8a2d-6083-4d2c-87b1-1c6c534d04ef";
const rice = {
  id: "cm22345678901234567890123", userId, name: "Rice", normalizedName: "rice", quantity: "1", unit: "kg",
  brand: null, modifiers: [], packageQuantity: null, packageUnit: null, location: "Pantry",
  expiresOn: new Date("2027-01-01T00:00:00.000Z"),
  createdAt: new Date("2026-12-01T00:00:00.000Z"), updatedAt: new Date("2026-12-01T00:00:00.000Z"),
};
const useRice = { pantryItemId: rice.id, expectedQuantity: "1", expectedUnit: "kg", quantity: "700", unit: "g" };
const input = { id, recipeId, servings: 4, plannedMeal: null, items: [useRice] };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation(async (callback) => callback({
    plannedMeal: { count: mocks.plannedCount },
    simpleMeal: { findFirst: mocks.simpleMeal },
    cookedMeal: { findFirst: mocks.repeated, count: mocks.cookedCount, create: mocks.createCooked, delete: mocks.deleteCooked },
    pantryItem: {
      findMany: mocks.pantryItems,
      update: mocks.updatePantry, deleteMany: mocks.deletePantry, createMany: mocks.createPantry,
    },
  }));
  mocks.recipe.mockResolvedValue({ id: recipeId });
  mocks.repeated.mockResolvedValue(null);
  mocks.pantryItems.mockResolvedValue([rice]);
  mocks.createCooked.mockResolvedValue({ id });
});

describe("recordCookedMeal", () => {
  it("updates what is left and keeps the original for undo", async () => {
    await expect(recordCookedMeal(userId, input)).resolves.toEqual({ id });

    expect(mocks.updatePantry).toHaveBeenCalledWith({ where: { id: rice.id, userId }, data: { quantity: "700", unit: "g" } });
    expect(mocks.createCooked.mock.calls[0][0].data).toMatchObject({
      id, userId, recipeId, servings: 4, plannedDate: null,
      changes: [{ before: { id: rice.id, quantity: "1", unit: "kg" }, after: { quantity: "700", unit: "g" } }],
    });
  });

  it("removes items that are used up", async () => {
    await recordCookedMeal(userId, { ...input, items: [{ ...useRice, quantity: "0" }] });

    expect(mocks.deletePantry).toHaveBeenCalledWith({ where: { id: { in: [rice.id] }, userId } });
    expect(mocks.createCooked.mock.calls[0][0].data.changes[0].after).toBeNull();
  });

  it("does not use stock again when a request is repeated", async () => {
    mocks.repeated.mockResolvedValue({ id });

    await expect(recordCookedMeal(userId, input)).resolves.toEqual({ id });
    expect(mocks.updatePantry).not.toHaveBeenCalled();
    expect(mocks.createCooked).not.toHaveBeenCalled();
  });

  it("returns the winner when the same request runs twice at once", async () => {
    mocks.transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Duplicate", { code: "P2002", clientVersion: "7" }));
    mocks.repeated.mockResolvedValueOnce(null).mockResolvedValueOnce({ id });

    await expect(recordCookedMeal(userId, input)).resolves.toEqual({ id });
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });

  it("rejects amounts that changed, grew, or belong to someone else", async () => {
    await expect(recordCookedMeal(userId, { ...input, items: [{ ...useRice, expectedQuantity: "2" }] }))
      .rejects.toBeInstanceOf(CookedMealPantryChangedError);
    await expect(recordCookedMeal(userId, { ...input, items: [{ ...useRice, quantity: "1500" }] }))
      .rejects.toBeInstanceOf(CookedMealInvalidAmountError);
    mocks.pantryItems.mockResolvedValue([]);
    await expect(recordCookedMeal(userId, input)).rejects.toBeInstanceOf(CookedMealPantryChangedError);
    mocks.recipe.mockResolvedValue(null);
    await expect(recordCookedMeal(userId, input)).rejects.toBeInstanceOf(RecipeNotFoundError);
    expect(mocks.createCooked).not.toHaveBeenCalled();
  });

  it("cooks a planned meal only once", async () => {
    const planned = { ...input, plannedMeal: { date: "2026-12-20", mealSlot: "dinner" as const } };
    mocks.plannedCount.mockResolvedValue(1);
    mocks.cookedCount.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

    await recordCookedMeal(userId, planned);
    expect(mocks.plannedCount).toHaveBeenCalledWith({ where: {
      recipeId, dayOffset: 6, mealSlot: "dinner",
      weeklyPlan: { userId, weekStart: new Date("2026-12-14T00:00:00.000Z") },
    } });
    await expect(recordCookedMeal(userId, planned)).rejects.toBeInstanceOf(CookedMealAlreadyCookedError);
    expect(mocks.updatePantry).toHaveBeenCalledTimes(1);
  });
});

describe("marking a meal without a recipe as done", () => {
  const simpleMealId = "37fd8a2d-6083-4d2c-87b1-1c6c534d04ef";
  const done = { id, simpleMealId, servings: null, plannedMeal: null, items: [] };

  it("keeps the day it was planned for, and uses up what was checked", async () => {
    mocks.simpleMeal.mockResolvedValue({ dayOffset: 3, mealSlot: "dinner", weeklyPlan: { weekStart: new Date("2026-12-14T00:00:00.000Z") } });

    await expect(recordCookedMeal(userId, { ...done, items: [useRice] })).resolves.toEqual({ id });
    expect(mocks.recipe).not.toHaveBeenCalled();
    expect(mocks.simpleMeal).toHaveBeenCalledWith(expect.objectContaining({ where: { id: simpleMealId, weeklyPlan: { userId }, cookedMeal: null } }));
    expect(mocks.updatePantry).toHaveBeenCalledOnce();
    expect(mocks.createCooked.mock.calls[0][0].data).toMatchObject({
      simpleMealId, plannedDate: new Date("2026-12-17T00:00:00.000Z"), mealSlot: "dinner",
    });
  });

  it("stops when it is already done, off the plan, or someone else's", async () => {
    mocks.simpleMeal.mockResolvedValue(null);

    await expect(recordCookedMeal(userId, done)).rejects.toBeInstanceOf(CookedMealAlreadyCookedError);
    expect(mocks.createCooked).not.toHaveBeenCalled();
  });

  it("needs either a recipe or a meal without one, not both", () => {
    expect(cookedMealInputSchema.safeParse(done).success).toBe(true);
    expect(cookedMealInputSchema.safeParse({ ...done, recipeId }).success).toBe(false);
    expect(cookedMealInputSchema.safeParse({ ...done, simpleMealId: undefined }).success).toBe(false);
  });
});

describe("undoCookedMeal", () => {
  const before = { ...rice, userId: undefined, updatedAt: undefined, expiresOn: rice.expiresOn.toISOString(), createdAt: rice.createdAt.toISOString() };

  it("restores amounts and brings back removed items", async () => {
    const eggs = { ...before, id: "eggs", name: "Eggs", quantity: "2", unit: null };
    mocks.repeated.mockResolvedValue({ changes: [{ before, after: { quantity: "700", unit: "g" } }, { before: eggs, after: null }] });
    mocks.pantryItems.mockResolvedValue([{ ...rice, quantity: "700", unit: "g" }]);

    await expect(undoCookedMeal(userId, id)).resolves.toEqual({ unrestoredNames: [] });
    expect(mocks.updatePantry).toHaveBeenCalledWith({ where: { id: rice.id, userId }, data: { quantity: "1", unit: "kg" } });
    expect(mocks.createPantry.mock.calls[0][0].data).toMatchObject([{ id: "eggs", userId, quantity: "2", expiresOn: rice.expiresOn }]);
    expect(mocks.deleteCooked).toHaveBeenCalledWith({ where: { id, userId } });
  });

  it("names items it could not restore", async () => {
    mocks.repeated.mockResolvedValue({ changes: [{ before, after: { quantity: "700", unit: "g" } }] });
    mocks.pantryItems.mockResolvedValue([]);

    await expect(undoCookedMeal(userId, id)).resolves.toEqual({ unrestoredNames: ["Rice"] });
    expect(mocks.createPantry).not.toHaveBeenCalled();
  });

  it("rejects an unknown meal", async () => {
    await expect(undoCookedMeal(userId, id)).rejects.toBeInstanceOf(CookedMealNotFoundError);
  });
});
