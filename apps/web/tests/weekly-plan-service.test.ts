import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  findWeeklyPlanMock,
  transactionMock,
  createWeeklyPlanMock,
  updateWeeklyPlanMock,
  deleteMealsMock,
  createMealsMock,
  findSavedWeeklyPlanMock,
  findCookedMealsMock,
  findRecipesMock,
  simpleMealMock,
  savedSimpleMealsMock,
} = vi.hoisted(() => ({
  findRecipesMock: vi.fn(),
  simpleMealMock: { deleteMany: vi.fn(), findMany: vi.fn(), update: vi.fn(), createMany: vi.fn() },
  savedSimpleMealsMock: vi.fn(),
  findWeeklyPlanMock: vi.fn(),
  transactionMock: vi.fn(),
  createWeeklyPlanMock: vi.fn(),
  updateWeeklyPlanMock: vi.fn(),
  deleteMealsMock: vi.fn(),
  createMealsMock: vi.fn(),
  findSavedWeeklyPlanMock: vi.fn(),
  findCookedMealsMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    weeklyPlan: {
      findUnique: findWeeklyPlanMock,
    },
    recipe: {
      findMany: findRecipesMock,
    },
    simpleMeal: {
      findMany: savedSimpleMealsMock,
    },
    cookedMeal: {
      findMany: findCookedMealsMock,
    },
    $transaction: transactionMock,
  },
}));

import { Prisma } from "@/generated/prisma/client";
import { ContentBlockedError } from "@/lib/content-filter";
import {
  getWeeklyPlan,
  saveWeeklyPlan,
  WeeklyPlanReferenceError,
  WeeklyPlanRevisionConflictError,
} from "@/services/weekly-plan-service";

const recipeId = "cm12345678901234567890123";
const secondRecipeId = "cm22345678901234567890123";
const planId = "cm32345678901234567890123";
const mealId = "cm42345678901234567890123";
const userId = "cm52345678901234567890123";
const weekStart = "2026-09-28";
const weekStartDate = new Date("2026-09-28T00:00:00.000Z");
const updatedAt = new Date("2026-10-01T12:00:00.000Z");
const persistedPlan = {
  id: planId,
  weekStart: weekStartDate,
  revision: 0,
  updatedAt,
  meals: [
    {
      id: mealId,
      recipeId,
      dayOffset: 0,
      position: 0,
      mealSlot: null,
    },
  ],
  simpleMeals: [],
};

const weeklyPlanSelect = {
  id: true,
  weekStart: true,
  revision: true,
  updatedAt: true,
  meals: {
    where: { recipe: { holds: { none: {} } } },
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
    select: { id: true, dayOffset: true, mealSlot: true, name: true, ingredients: true, cookedMeal: { select: { id: true } } },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  findCookedMealsMock.mockResolvedValue([]);
  transactionMock.mockImplementation(async (operation) =>
    operation({
      weeklyPlan: {
        create: createWeeklyPlanMock,
        updateManyAndReturn: updateWeeklyPlanMock,
        findUniqueOrThrow: findSavedWeeklyPlanMock,
      },
      plannedMeal: {
        deleteMany: deleteMealsMock,
        createMany: createMealsMock,
      },
      simpleMeal: simpleMealMock,
    }),
  );
});

describe("getWeeklyPlan", () => {
  it("returns a serialized plan with ordered meals", async () => {
    findWeeklyPlanMock.mockResolvedValue(persistedPlan);

    await expect(getWeeklyPlan(userId, weekStart)).resolves.toEqual({
      ...persistedPlan,
      weekStart,
      meals: [{ ...persistedPlan.meals[0], cookedMealId: null }],
    });
    expect(findWeeklyPlanMock).toHaveBeenCalledWith({
      where: {
        userId_weekStart: {
          userId,
          weekStart: weekStartDate,
        },
      },
      select: weeklyPlanSelect,
    });
  });

  it("marks each cooked meal once, by day, slot, and recipe", async () => {
    const dinner = { ...persistedPlan.meals[0], dayOffset: 1, mealSlot: "dinner" };
    findWeeklyPlanMock.mockResolvedValue({
      ...persistedPlan,
      meals: [
        { ...dinner, id: "lunch", mealSlot: "lunch" },
        { ...dinner, id: "first", position: 1 },
        { ...dinner, id: "second", position: 2 },
        { ...dinner, id: "next-day", dayOffset: 2 },
      ],
    });
    findCookedMealsMock.mockResolvedValue([
      { id: "cooked", recipeId, plannedDate: new Date("2026-09-29T00:00:00.000Z"), mealSlot: "dinner" },
    ]);

    const plan = await getWeeklyPlan(userId, weekStart);

    expect(plan?.meals.map((meal) => meal.cookedMealId)).toEqual([null, "cooked", null, null]);
  });

  it("returns meals without a recipe apart from the recipes, with whether they are done", async () => {
    const leftovers = { id: "27fd8a2d-6083-4d2c-87b1-1c6c534d04ef", dayOffset: 3, mealSlot: "dinner", name: "Leftovers", ingredients: [] };
    findWeeklyPlanMock.mockResolvedValue({ ...persistedPlan, simpleMeals: [{ ...leftovers, cookedMeal: { id: "done" } }] });

    await expect(getWeeklyPlan(userId, weekStart)).resolves.toMatchObject({ simpleMeals: [{ ...leftovers, cookedMealId: "done" }] });
  });

  it("returns null for an uncreated week", async () => {
    findWeeklyPlanMock.mockResolvedValue(null);

    await expect(getWeeklyPlan(userId, weekStart)).resolves.toBeNull();
  });
});

describe("saveWeeklyPlan", () => {
  it("atomically replaces meals and permits repeated recipes", async () => {
    const input = {
      expectedRevision: null,
      meals: [
        { recipeId, dayOffset: 0, position: 0, mealSlot: "breakfast" as const, plannedServings: 2 },
        { recipeId, dayOffset: 2, position: 0, mealSlot: "lunch" as const },
        { recipeId: secondRecipeId, dayOffset: 2, position: 1, mealSlot: "dinner" as const },
      ],
    };
    findRecipesMock.mockResolvedValueOnce([{ id: recipeId, servings: 4 }, { id: secondRecipeId, servings: null }]);
    createWeeklyPlanMock.mockResolvedValue({ id: planId });
    findSavedWeeklyPlanMock.mockResolvedValue(persistedPlan);

    await expect(saveWeeklyPlan(userId, weekStart, input)).resolves.toEqual({
      ...persistedPlan,
      weekStart,
    });

    expect(transactionMock).toHaveBeenCalledOnce();
    expect(findRecipesMock).toHaveBeenCalledExactlyOnceWith({
      where: { userId, id: { in: [recipeId, secondRecipeId] } },
      select: { id: true, servings: true },
    });
    expect(createWeeklyPlanMock).toHaveBeenCalledWith({
      data: { userId, weekStart: weekStartDate },
      select: { id: true },
    });
    expect(createMealsMock).toHaveBeenCalledWith({
      data: input.meals.map((meal) => ({ weeklyPlanId: planId, ...meal })),
    });
    expect(findSavedWeeklyPlanMock).toHaveBeenCalledWith({
      where: { id: planId },
      select: weeklyPlanSelect,
    });
  });

  it("saves an empty week without unnecessary reference or create queries", async () => {
    createWeeklyPlanMock.mockResolvedValue({ id: planId });
    findSavedWeeklyPlanMock.mockResolvedValue({ ...persistedPlan, meals: [] });

    await saveWeeklyPlan(userId, weekStart, { expectedRevision: null, meals: [] });

    expect(findRecipesMock).not.toHaveBeenCalled();
    expect(createMealsMock).not.toHaveBeenCalled();
    expect(deleteMealsMock).not.toHaveBeenCalled();
  });

  it("rejects an unknown recipe before replacing the plan", async () => {
    findRecipesMock.mockResolvedValue([]);

    await expect(
      saveWeeklyPlan(userId, weekStart, {
        expectedRevision: null,
        meals: [{ recipeId, dayOffset: 0, position: 0 }],
      }),
    ).rejects.toBeInstanceOf(WeeklyPlanReferenceError);

    expect(createWeeklyPlanMock).not.toHaveBeenCalled();
    expect(deleteMealsMock).not.toHaveBeenCalled();
  });

  it("drops planned servings for a recipe whose serving yield was cleared", async () => {
    findRecipesMock.mockResolvedValueOnce([{ id: recipeId, servings: null }, { id: secondRecipeId, servings: 2 }]);
    createWeeklyPlanMock.mockResolvedValue({ id: planId });
    findSavedWeeklyPlanMock.mockResolvedValue(persistedPlan);

    await saveWeeklyPlan(userId, weekStart, {
      expectedRevision: null,
      meals: [
        { recipeId, dayOffset: 0, position: 0, plannedServings: 2 },
        { recipeId: secondRecipeId, dayOffset: 1, position: 0, plannedServings: 3 },
      ],
    });

    expect(createMealsMock).toHaveBeenCalledWith({
      data: [
        { weeklyPlanId: planId, recipeId, dayOffset: 0, position: 0, plannedServings: null },
        { weeklyPlanId: planId, recipeId: secondRecipeId, dayOffset: 1, position: 0, plannedServings: 3 },
      ],
    });
  });

  describe("meals without a recipe", () => {
    const kept = { id: "27fd8a2d-6083-4d2c-87b1-1c6c534d04ef", dayOffset: 0, mealSlot: "dinner" as const, name: "Leftovers", ingredients: [] };
    const added = { id: "37fd8a2d-6083-4d2c-87b1-1c6c534d04ef", dayOffset: 2, mealSlot: "lunch" as const, name: "Grilled cheese", ingredients: ["Bread", "Cheese"] };
    beforeEach(() => {
      updateWeeklyPlanMock.mockResolvedValue([{ id: planId }]);
      findSavedWeeklyPlanMock.mockResolvedValue(persistedPlan);
      simpleMealMock.findMany.mockResolvedValue([{ ...kept, position: 0, weeklyPlanId: planId }]);
    });

    it("keeps unchanged ones in place, adds new ones and removes the rest", async () => {
      await saveWeeklyPlan(userId, weekStart, { expectedRevision: 1, meals: [], simpleMeals: [kept, added] });

      expect(simpleMealMock.deleteMany).toHaveBeenCalledWith({ where: { weeklyPlanId: planId, id: { notIn: [kept.id, added.id] } } });
      expect(simpleMealMock.update).not.toHaveBeenCalled();
      expect(simpleMealMock.createMany).toHaveBeenCalledWith({ data: [{ ...added, position: 1, weeklyPlanId: planId }] });
    });

    it("changes a saved one without replacing it", async () => {
      await saveWeeklyPlan(userId, weekStart, { expectedRevision: 1, meals: [], simpleMeals: [{ ...kept, name: "Takeout" }] });

      expect(simpleMealMock.update).toHaveBeenCalledWith({
        where: { id: kept.id, weeklyPlanId: planId },
        data: { dayOffset: 0, mealSlot: "dinner", name: "Takeout", ingredients: [], position: 0 },
      });
      expect(simpleMealMock.createMany).not.toHaveBeenCalled();
    });

    it("leaves them alone when an older app saves the week without them", async () => {
      await saveWeeklyPlan(userId, weekStart, { expectedRevision: 1, meals: [] });

      for (const method of Object.values(simpleMealMock)) { expect(method).not.toHaveBeenCalled(); }
    });

    it("turns away blocked words that are new, but not ones already saved", async () => {
      const rude = { ...kept, name: "Cocaine" };
      savedSimpleMealsMock.mockResolvedValue([]);
      await expect(saveWeeklyPlan(userId, weekStart, { expectedRevision: 1, meals: [], simpleMeals: [rude] })).rejects.toBeInstanceOf(ContentBlockedError);
      await expect(saveWeeklyPlan(userId, weekStart, { expectedRevision: 1, meals: [], simpleMeals: [{ ...kept, ingredients: ["Cocaine"] }] })).rejects.toBeInstanceOf(ContentBlockedError);
      expect(transactionMock).not.toHaveBeenCalled();

      savedSimpleMealsMock.mockResolvedValue([rude]);
      await expect(saveWeeklyPlan(userId, weekStart, { expectedRevision: 1, meals: [], simpleMeals: [rude] })).resolves.toBeDefined();
    });
  });

  it("translates a foreign-key race to a safe reference error", async () => {
    findRecipesMock.mockResolvedValue([{ id: recipeId, servings: null }]);
    createWeeklyPlanMock.mockResolvedValue({ id: planId });
    deleteMealsMock.mockResolvedValue({ count: 0 });
    createMealsMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Foreign key failed", {
        code: "P2003",
        clientVersion: "7.10.0",
      }),
    );

    await expect(
      saveWeeklyPlan(userId, weekStart, {
        expectedRevision: null,
        meals: [{ recipeId, dayOffset: 0, position: 0 }],
      }),
    ).rejects.toBeInstanceOf(WeeklyPlanReferenceError);
  });

  it("updates an existing week only at the loaded revision", async () => {
    updateWeeklyPlanMock.mockResolvedValue([{ id: planId }]);
    findSavedWeeklyPlanMock.mockResolvedValue({ ...persistedPlan, revision: 4 });

    await expect(saveWeeklyPlan(userId, weekStart, { expectedRevision: 3, meals: [] }))
      .resolves.toMatchObject({ revision: 4 });
    expect(updateWeeklyPlanMock).toHaveBeenCalledWith({
      where: { userId, weekStart: weekStartDate, revision: 3 },
      data: { revision: { increment: 1 }, updatedAt: expect.any(Date) },
      select: { id: true },
    });
    expect(deleteMealsMock).toHaveBeenCalledWith({ where: { weeklyPlanId: planId } });
  });

  it("rejects a stale week before replacing meals", async () => {
    updateWeeklyPlanMock.mockResolvedValue([]);
    await expect(saveWeeklyPlan(userId, weekStart, { expectedRevision: 2, meals: [] }))
      .rejects.toBeInstanceOf(WeeklyPlanRevisionConflictError);
    expect(deleteMealsMock).not.toHaveBeenCalled();
  });

  it("rejects creating a week that another client already created", async () => {
    createWeeklyPlanMock.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Unique failed", {
      code: "P2002", clientVersion: "7.10.0",
    }));
    await expect(saveWeeklyPlan(userId, weekStart, { expectedRevision: null, meals: [] }))
      .rejects.toBeInstanceOf(WeeklyPlanRevisionConflictError);
    expect(deleteMealsMock).not.toHaveBeenCalled();
  });
});
