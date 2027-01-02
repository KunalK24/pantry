import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";

const {
  createIngredientsMock,
  transactionCreateIngredientsMock,
  createRecipeMock,
  findManyRecipesMock,
  findRecipeByIdMock,
  updateRecipeMock,
  transactionMock,
  transactionFindRecipeMock,
  transactionUpdateRecipeMock,
  transactionFindSavedRecipeMock,
  transactionCreateRecipeIngredientsMock,
  transactionDeleteRecipeMock,
  transactionRemoveIngredientsMock,
  transactionClearPlannedServingsMock,
} = vi.hoisted(() => ({
  transactionClearPlannedServingsMock: vi.fn(),
  createIngredientsMock: vi.fn(),
  transactionCreateIngredientsMock: vi.fn(),
  createRecipeMock: vi.fn(),
  findManyRecipesMock: vi.fn(),
  findRecipeByIdMock: vi.fn(),
  updateRecipeMock: vi.fn(),
  transactionMock: vi.fn(),
  transactionFindRecipeMock: vi.fn(),
  transactionUpdateRecipeMock: vi.fn(),
  transactionFindSavedRecipeMock: vi.fn(),
  transactionCreateRecipeIngredientsMock: vi.fn(),
  transactionDeleteRecipeMock: vi.fn(),
  transactionRemoveIngredientsMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ingredient: { createMany: createIngredientsMock },
    recipe: {
      create: createRecipeMock,
      findMany: findManyRecipesMock,
      findUnique: findRecipeByIdMock,
      update: updateRecipeMock,
    },
    $transaction: transactionMock,
  },
}));

import {
  changeRecipeNote,
  createRecipe,
  deleteRecipe,
  getRecipeById,
  listRecipes,
  RecipeNotFoundError,
  updateRecipe,
} from "@/services/recipe-service";
import { Prisma } from "@/generated/prisma/client";
import type { RecipeInput } from "@/schemas/recipe";

const userId = "cm92345678901234567890123";

const completeRecipe = {
  notes: [],
  id: "cm12345678901234567890123",
  name: "Tomato Soup",
  description: "A quick soup",
  instructions: ["Simmer until warm."],
  mealType: "lunch",
  timeMinutes: 30,
  isFavorite: true,
  createdAt: new Date("2026-09-24T12:00:00.000Z"),
  updatedAt: new Date("2026-09-25T12:00:00.000Z"),
  ingredients: [
    {
      recipeId: "cm12345678901234567890123",
      ingredientId: "ingredient_new_1",
      quantity: "2 cans",
      unit: null,
      brand: null,
      modifiers: [],
      packageQuantity: null,
      packageUnit: null,
      ingredient: {
        id: "ingredient_new_1",
        name: "Tomatoes",
        normalizedName: "tomatoes",
      },
    },
    {
      recipeId: "cm12345678901234567890123",
      ingredientId: "ingredient_new_2",
      quantity: "to taste",
      unit: null,
      brand: null,
      modifiers: [],
      packageQuantity: null,
      packageUnit: null,
      ingredient: {
        id: "ingredient_new_2",
        name: "Salt",
        normalizedName: "salt",
      },
    },
  ],
};

const flattenedRecipe = {
  id: completeRecipe.id,
  imageUrl: null,
  imageVersion: null,
  name: completeRecipe.name,
  description: completeRecipe.description,
  instructions: completeRecipe.instructions,
  mealType: completeRecipe.mealType,
  timeMinutes: completeRecipe.timeMinutes,
  isFavorite: completeRecipe.isFavorite,
  isShared: false,
  savedFromName: null,
  notes: [],
  sourceUrl: null,
  createdAt: completeRecipe.createdAt,
  updatedAt: completeRecipe.updatedAt,
  ingredients: [
    { name: "Tomatoes", normalizedName: "tomatoes", quantity: "2 cans", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
    { name: "Salt", normalizedName: "salt", quantity: "to taste", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();

  transactionMock.mockImplementation(async (operation) =>
    Array.isArray(operation) ? Promise.all(operation) : operation({
      $executeRaw: transactionRemoveIngredientsMock,
      recipe: {
        findUnique: transactionFindRecipeMock,
        findUniqueOrThrow: transactionFindSavedRecipeMock,
        update: transactionUpdateRecipeMock,
        delete: transactionDeleteRecipeMock,
      },
      recipeIngredient: {
        createMany: transactionCreateRecipeIngredientsMock,
      },
      ingredient: {
        createMany: transactionCreateIngredientsMock,
      },
      plannedMeal: {
        updateMany: transactionClearPlannedServingsMock,
      },
    }),
  );
});

const ingredientOrder = [{ position: "asc" }, { ingredientId: "asc" }];

/** All ingredients are saved by one statement, and each link points at its own ingredient in order. */
function expectIngredientBatch(createIngredients: Mock, links: { ingredientId: string }[], names: [name: string, normalizedName: string][]) {
  expect(createIngredients).toHaveBeenCalledOnce();
  const { data } = createIngredients.mock.calls[0][0] as { data: { id: string; name: string; normalizedName: string }[] };
  expect(data.map(({ name, normalizedName }) => [name, normalizedName])).toEqual(names);
  expect(new Set(data.map(({ id }) => id)).size).toBe(names.length);
  expect(links.map(({ ingredientId }) => ingredientId)).toEqual(data.map(({ id }) => id));
}

describe("createRecipe", () => {
  it("saves an ingredient without an amount as blank, even when its name starts with a number", async () => {
    createRecipeMock.mockResolvedValue(completeRecipe);
    await createRecipe("user-1", {
      name: "Eggs", instructions: ["Fry."],
      ingredients: [{ name: "salt", quantity: "" }, { name: "2 eggs", quantity: "" }],
    });
    expect(createRecipeMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      ingredients: { createMany: { data: [
        expect.objectContaining({ quantity: null }), expect.objectContaining({ quantity: null }),
      ] } },
    }) }));
  });

  it("stores ingredient names in title case and decimal quantities as fractions", async () => {
    createRecipeMock.mockResolvedValue({
      ...completeRecipe,
      ingredients: [{
        ...completeRecipe.ingredients[0],
        quantity: "0.75",
        ingredient: { ...completeRecipe.ingredients[0].ingredient, name: "OLIVE OIL" },
      }],
    });

    await expect(createRecipe(userId, {
      name: "Soup",
      instructions: ["Cook."],
      ingredients: [{ name: "olive oil", quantity: "0.75", unit: "cup" }],
    })).resolves.toMatchObject({
      ingredients: [{ name: "Olive Oil", quantity: "3/4" }],
    });
    expect(createRecipeMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        ingredients: { createMany: { data: [expect.objectContaining({ quantity: "3/4" })] } },
      }),
    }));
    expectIngredientBatch(createIngredientsMock, createRecipeMock.mock.calls[0][0].data.ingredients.createMany.data, [["Olive Oil", "olive oil"]]);
  });

  it("creates and flattens a recipe with ingredients", async () => {
    const createdAt = new Date("2026-09-24T12:00:00.000Z");
    const updatedAt = new Date("2026-09-24T12:00:00.000Z");
    const persistedRecipe = {
      id: "recipe_1",
      name: "Tomato Soup",
      description: "A quick soup",
      instructions: ["Simmer until warm."],
      mealType: "lunch",
      timeMinutes: 30,
      notes: [],
      isFavorite: false,
      createdAt,
      updatedAt,
      ingredients: [
        {
          recipeId: "recipe_1",
          ingredientId: "ingredient_1",
          quantity: "2",
          unit: "cans",
          brand: null,
          modifiers: [],
          packageQuantity: null,
          packageUnit: null,
          ingredient: {
            id: "ingredient_1",
            name: "Tomatoes",
            normalizedName: "tomatoes",
          },
        },
        {
          recipeId: "recipe_1",
          ingredientId: "ingredient_2",
          quantity: "1/2",
          unit: "cup",
          brand: null,
          modifiers: [],
          packageQuantity: null,
          packageUnit: null,
          ingredient: {
            id: "ingredient_2",
            name: "Stock",
            normalizedName: "stock",
          },
        },
        {
          recipeId: "recipe_1",
          ingredientId: "ingredient_3",
          quantity: "1-2",
          unit: "minutes",
          brand: null,
          modifiers: [],
          packageQuantity: null,
          packageUnit: null,
          ingredient: {
            id: "ingredient_3",
            name: "Simmer time",
            normalizedName: "simmer time",
          },
        },
        {
          recipeId: "recipe_1",
          ingredientId: "ingredient_4",
          quantity: "to taste",
          unit: null,
          brand: null,
          modifiers: [],
          packageQuantity: null,
          packageUnit: null,
          ingredient: {
            id: "ingredient_4",
            name: "Salt",
            normalizedName: "salt",
          },
        },
      ],
    };

    createRecipeMock.mockResolvedValue(persistedRecipe);

    await expect(
      createRecipe(userId, {
        name: "Tomato Soup",
        description: "A quick soup",
        instructions: ["Simmer until warm."],
        mealType: "lunch",
        timeMinutes: 30,
        ingredients: [
          { name: "Tomatoes", quantity: "2", unit: "cans" },
          { name: "Stock", quantity: "1/2", unit: "cup" },
          { name: "Simmer time", quantity: "1-2", unit: "minutes" },
          { name: "Salt", quantity: "to taste" },
        ],
      }),
    ).resolves.toEqual({
      id: "recipe_1",
      imageUrl: null,
      imageVersion: null,
      name: "Tomato Soup",
      description: "A quick soup",
      instructions: ["Simmer until warm."],
      mealType: "lunch",
      timeMinutes: 30,
      isFavorite: false,
      isShared: false,
      savedFromName: null,
      notes: [],
      sourceUrl: null,
      createdAt,
      updatedAt,
      ingredients: [
        { name: "Tomatoes", normalizedName: "tomatoes", quantity: "2", unit: "cans", brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
        { name: "Stock", normalizedName: "stock", quantity: "1/2", unit: "cup", brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
        { name: "Simmer Time", normalizedName: "simmer time", quantity: "1-2", unit: "minutes", brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
        { name: "Salt", normalizedName: "salt", quantity: "to taste", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null },
      ],
    });

    expect(createRecipeMock).toHaveBeenCalledWith({
      data: {
        userId,
        name: "Tomato Soup",
        description: "A quick soup",
        instructions: ["Simmer until warm."],
        mealType: "lunch",
        timeMinutes: 30,
        servings: null,
        sourceUrl: null,
        ingredients: {
          createMany: { data: [
            {
              position: 0,
              quantity: "2",
              unit: "cans",
              brand: null,
              modifiers: [],
              packageQuantity: null,
              packageUnit: null,
              ingredientId: expect.any(String),
            },
            {
              position: 1,
              quantity: "1/2",
              unit: "cup",
              brand: null,
              modifiers: [],
              packageQuantity: null,
              packageUnit: null,
              ingredientId: expect.any(String),
            },
            {
              position: 2,
              quantity: "1-2",
              unit: "minutes",
              brand: null,
              modifiers: [],
              packageQuantity: null,
              packageUnit: null,
              ingredientId: expect.any(String),
            },
            {
              position: 3,
              quantity: "to taste",
              unit: null,
              brand: null,
              modifiers: [],
              packageQuantity: null,
              packageUnit: null,
              ingredientId: expect.any(String),
            },
          ] },
        },
      },
      include: {
        image: { select: { updatedAt: true } },
        savedFromUser: { select: { name: true } },
        share: { select: { recipeId: true } },
        ingredients: {
          orderBy: ingredientOrder,
          include: {
            ingredient: true,
          },
        },
      },
    });
    expectIngredientBatch(createIngredientsMock, createRecipeMock.mock.calls[0][0].data.ingredients.createMany.data,
      [["Tomatoes", "tomatoes"], ["Stock", "stock"], ["Simmer Time", "simmer time"], ["Salt", "salt"]]);
  });
});

describe("listRecipes", () => {
  it("returns recipe summaries using newest-updated ordering", async () => {
    const persistedRecipes = [
      {
        id: "recipe_2",
        name: "New recipe",
        description: null,
        mealType: "breakfast",
        timeMinutes: 10,
        isFavorite: true,
        updatedAt: new Date("2026-09-25T12:00:00.000Z"),
        image: { updatedAt: new Date("2026-09-25T12:00:00.000Z") },
        ingredients: [
          {
            quantity: "2",
            unit: "large",
            brand: null,
            modifiers: [],
            packageQuantity: null,
            packageUnit: null,
            ingredient: { name: "Eggs", normalizedName: "eggs" },
          },
        ],
      },
      {
        id: "recipe_1",
        name: "Old recipe",
        description: "Earlier",
        mealType: null,
        timeMinutes: null,
        isFavorite: false,
        updatedAt: new Date("2026-09-24T12:00:00.000Z"),
        image: null,
        ingredients: [
          {
            quantity: "to taste",
            unit: null,
            brand: null,
            modifiers: [],
            packageQuantity: null,
            packageUnit: null,
            ingredient: { name: "Salt", normalizedName: "salt" },
          },
        ],
      },
    ];
    findManyRecipesMock.mockResolvedValue(persistedRecipes);

    await expect(listRecipes(userId)).resolves.toEqual([
      {
        id: "recipe_2",
        imageUrl: "/api/recipes/recipe_2/image",
        imageVersion: new Date("2026-09-25T12:00:00.000Z").getTime().toString(36),
        name: "New recipe",
        description: null,
        mealType: "breakfast",
        timeMinutes: 10,
        isFavorite: true,
        isShared: false,
        updatedAt: new Date("2026-09-25T12:00:00.000Z"),
        ingredients: [{ name: "Eggs", normalizedName: "eggs", quantity: "2", unit: "large", brand: null, modifiers: [], packageQuantity: null, packageUnit: null }],
      },
      {
        id: "recipe_1",
        imageUrl: null,
        imageVersion: null,
        name: "Old recipe",
        description: "Earlier",
        mealType: null,
        timeMinutes: null,
        isFavorite: false,
        isShared: false,
        updatedAt: new Date("2026-09-24T12:00:00.000Z"),
        ingredients: [{ name: "Salt", normalizedName: "salt", quantity: "to taste", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null }],
      },
    ]);
    expect(findManyRecipesMock).toHaveBeenCalledOnce();
    expect(findManyRecipesMock).toHaveBeenCalledWith({
      where: {
        userId,
        holds: { none: {} },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        mealType: true,
        timeMinutes: true,
        servings: true,
        isFavorite: true,
        updatedAt: true,
        image: { select: { updatedAt: true } },
        share: { select: { recipeId: true } },
        ingredients: {
          orderBy: ingredientOrder,
          select: {
            quantity: true,
            unit: true,
            brand: true,
            modifiers: true,
            packageQuantity: true,
            packageUnit: true,
            ingredient: {
              select: { name: true, normalizedName: true },
            },
          },
        },
      },
    });
  });
});

describe("getRecipeById", () => {
  it("loads and flattens a complete recipe", async () => {
    findRecipeByIdMock.mockResolvedValue(completeRecipe);

    await expect(getRecipeById(userId, completeRecipe.id)).resolves.toEqual(
      flattenedRecipe,
    );
    expect(findRecipeByIdMock).toHaveBeenCalledWith({
      where: { id: completeRecipe.id, userId, holds: { none: {} } },
      include: {
        image: { select: { updatedAt: true } },
        savedFromUser: { select: { name: true } },
        share: { select: { recipeId: true } },
        ingredients: {
          orderBy: ingredientOrder,
          include: {
            ingredient: true,
          },
        },
      },
    });
  });

  it("throws the domain error when the recipe does not exist", async () => {
    findRecipeByIdMock.mockResolvedValue(null);

    await expect(
      getRecipeById(userId, completeRecipe.id),
    ).rejects.toBeInstanceOf(RecipeNotFoundError);
  });
});

describe("updateRecipe", () => {
  it("atomically replaces fields and ingredients, then removes old orphans", async () => {
    const input = {
      name: "Tomato Soup",
      description: "A quick soup",
      instructions: ["Simmer until warm."],
      mealType: "lunch",
      timeMinutes: 30,
      ingredients: [
        { name: "Tomatoes", quantity: "2 cans" },
        { name: "Salt", quantity: "to taste" },
      ],
    } satisfies RecipeInput;
    transactionFindSavedRecipeMock.mockResolvedValue(completeRecipe);

    await expect(
      updateRecipe(userId, completeRecipe.id, input),
    ).resolves.toEqual(flattenedRecipe);

    expect(transactionMock).toHaveBeenCalledOnce();
    expect(transactionUpdateRecipeMock).toHaveBeenCalledOnce();
    expect(transactionUpdateRecipeMock.mock.calls[0][0].data).not.toHaveProperty("servings");
    expect(transactionUpdateRecipeMock).toHaveBeenCalledWith({
      where: { id: completeRecipe.id, userId, holds: { none: {} } },
      data: {
        name: input.name,
        description: input.description,
        instructions: input.instructions,
        mealType: input.mealType,
        timeMinutes: input.timeMinutes,
      },
      select: { id: true },
    });
    const line = { recipeId: completeRecipe.id, brand: null, modifiers: [], packageQuantity: null, packageUnit: null, ingredientId: expect.any(String) };
    expect(transactionCreateRecipeIngredientsMock).toHaveBeenCalledWith({ data: [
      { ...line, position: 0, quantity: "2", unit: "can" },
      { ...line, position: 1, quantity: "to taste", unit: null },
    ] });
    expectIngredientBatch(transactionCreateIngredientsMock, transactionCreateRecipeIngredientsMock.mock.calls[0][0].data, [["Tomatoes", "tomatoes"], ["Salt", "salt"]]);
    // Checking the owner comes first, and the old ingredients go before the new ones are linked.
    const order = [transactionUpdateRecipeMock, transactionRemoveIngredientsMock, transactionCreateRecipeIngredientsMock]
      .map((mock) => mock.mock.invocationCallOrder[0]);
    expect(order).toEqual(order.toSorted((left, right) => left - right));
  });

  it("updates or clears servings only when the caller explicitly supplies it", async () => {
    transactionFindSavedRecipeMock.mockResolvedValue(completeRecipe);
    const input = {
      name: "Tomato Soup", instructions: ["Simmer"],
      ingredients: [{ name: "Tomato", quantity: "1" }],
    } satisfies RecipeInput;

    await updateRecipe(userId, completeRecipe.id, { ...input, servings: 4 });
    expect(transactionUpdateRecipeMock.mock.calls[0][0].data.servings).toBe(4);
    expect(transactionClearPlannedServingsMock).not.toHaveBeenCalled();

    await updateRecipe(userId, completeRecipe.id, { ...input, servings: null });
    expect(transactionUpdateRecipeMock.mock.calls[1][0].data.servings).toBeNull();
    // Saved plans cannot scale a recipe without a yield, so their planned servings go too.
    expect(transactionClearPlannedServingsMock).toHaveBeenCalledWith({
      where: { recipeId: completeRecipe.id, plannedServings: { not: null } },
      data: { plannedServings: null },
    });
  });

  it("changes nothing else when the recipe does not exist", async () => {
    transactionUpdateRecipeMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Record to update not found", {
        code: "P2025",
        clientVersion: "7.10.0",
      }),
    );

    await expect(
      updateRecipe(userId, completeRecipe.id, {
        name: "Tomato Soup",
        instructions: ["Simmer."],
        ingredients: [{ name: "Salt", quantity: "to taste" }],
      }),
    ).rejects.toBeInstanceOf(RecipeNotFoundError);

    expect(transactionRemoveIngredientsMock).not.toHaveBeenCalled();
  });

  it("propagates non-not-found Prisma errors unchanged", async () => {
    const prismaError = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed",
      {
        code: "P2002",
        clientVersion: "7.10.0",
      },
    );
    transactionUpdateRecipeMock.mockRejectedValue(prismaError);

    await expect(
      updateRecipe(userId, completeRecipe.id, {
        name: "Tomato Soup",
        instructions: ["Simmer."],
        ingredients: [{ name: "Salt", quantity: "to taste" }],
      }),
    ).rejects.toBe(prismaError);

    expect(transactionRemoveIngredientsMock).not.toHaveBeenCalled();
  });

  it("propagates transaction failures", async () => {
    transactionMock.mockRejectedValue(new Error("transaction rolled back"));

    await expect(
      updateRecipe(userId, completeRecipe.id, {
        name: "Tomato Soup",
        instructions: ["Simmer."],
        ingredients: [{ name: "Salt", quantity: "to taste" }],
      }),
    ).rejects.toThrow("transaction rolled back");
  });
});

describe("deleteRecipe", () => {
  it("removes ingredients before the recipe, and returns the flattened recipe", async () => {
    transactionFindRecipeMock.mockResolvedValue(completeRecipe);

    await expect(deleteRecipe(userId, completeRecipe.id)).resolves.toEqual(
      flattenedRecipe,
    );

    expect(transactionMock).toHaveBeenCalledOnce();
    expect(transactionFindRecipeMock).toHaveBeenCalledWith({
      where: { id: completeRecipe.id, userId, holds: { none: {} } },
      include: {
        image: { select: { updatedAt: true } },
        savedFromUser: { select: { name: true } },
        share: { select: { recipeId: true } },
        ingredients: {
          orderBy: ingredientOrder,
          include: { ingredient: true },
        },
      },
    });
    expect(transactionDeleteRecipeMock).toHaveBeenCalledWith({
      where: { id: completeRecipe.id, userId },
    });
    expect(transactionRemoveIngredientsMock.mock.invocationCallOrder[0])
      .toBeLessThan(transactionDeleteRecipeMock.mock.invocationCallOrder[0]);
  });

  it("throws the domain error before deleting when the recipe does not exist", async () => {
    transactionFindRecipeMock.mockResolvedValue(null);

    await expect(
      deleteRecipe(userId, completeRecipe.id),
    ).rejects.toBeInstanceOf(RecipeNotFoundError);

    expect(transactionRemoveIngredientsMock).not.toHaveBeenCalled();
    expect(transactionDeleteRecipeMock).not.toHaveBeenCalled();
  });

  it("maps a P2025 deletion failure to RecipeNotFoundError", async () => {
    transactionFindRecipeMock.mockResolvedValue(completeRecipe);
    transactionDeleteRecipeMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Record to delete not found", {
        code: "P2025",
        clientVersion: "7.10.0",
      }),
    );

    await expect(
      deleteRecipe(userId, completeRecipe.id),
    ).rejects.toBeInstanceOf(RecipeNotFoundError);

    expect(transactionRemoveIngredientsMock).toHaveBeenCalledOnce();
  });

  it("propagates unexpected database errors unchanged", async () => {
    const databaseError = new Error("database unavailable");
    transactionFindRecipeMock.mockRejectedValue(databaseError);

    await expect(deleteRecipe(userId, completeRecipe.id)).rejects.toBe(
      databaseError,
    );

    expect(transactionRemoveIngredientsMock).not.toHaveBeenCalled();
    expect(transactionDeleteRecipeMock).not.toHaveBeenCalled();
  });
});

describe("changeRecipeNote", () => {
  const change = async (notes: string[], before: string | null, after: string | null) => {
    updateRecipeMock.mockReset().mockResolvedValue(completeRecipe);
    findRecipeByIdMock.mockResolvedValue({ ...completeRecipe, notes });
    await changeRecipeNote(userId, completeRecipe.id, { before, after });
    const [{ where, data }] = updateRecipeMock.mock.calls[0];
    // A note saved in between is never lost.
    expect(where).toMatchObject({ id: completeRecipe.id, userId, notes: { equals: notes } });
    return data.notes;
  };

  it("adds, rewrites and removes one note, and keeps the others", async () => {
    await expect(change(["a", "b"], null, "c")).resolves.toEqual(["a", "b", "c"]);
    await expect(change(["a", "b", "c"], "b", "B")).resolves.toEqual(["a", "B", "c"]);
    await expect(change(["a", "b", "c"], "a", null)).resolves.toEqual(["b", "c"]);
  });

  it("refuses a fourth note, and a note that is no longer there", async () => {
    await expect(change(["a", "b", "c"], null, "d")).rejects.toThrow("up to 3 notes");
    await expect(change(["a"], "gone", "d")).rejects.toThrow("changed somewhere else");
    expect(updateRecipeMock).not.toHaveBeenCalled();
  });
});
