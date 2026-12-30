import { randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { RecipeInput } from "@/schemas/recipe";
import { recipeImageFields } from "@/lib/recipe-image-version";
import { Prisma } from "@/generated/prisma/client";

const ingredientOrder = [
  { position: "asc" },
  { ingredientId: "asc" },
] satisfies Prisma.RecipeIngredientOrderByWithRelationInput[];

const recipeWithIngredients = {
  image: { select: { updatedAt: true } },
  share: { select: { recipeId: true } },
  savedFromUser: { select: { name: true } },
  ingredients: {
    orderBy: ingredientOrder,
    include: {
      ingredient: true,
    },
  },
} satisfies Prisma.RecipeInclude;

type CompleteRecipe = Prisma.RecipeGetPayload<{
  include: typeof recipeWithIngredients;
}>;

function flattenRecipe(recipe: CompleteRecipe) {
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    instructions: recipe.instructions,
    mealType: recipe.mealType,
    timeMinutes: recipe.timeMinutes,
    servings: recipe.servings,
    isFavorite: recipe.isFavorite,
    isShared: Boolean(recipe.share),
    sourceUrl: recipe.sourceUrl ?? null,
    savedFromName: recipe.savedFromUser?.name ?? null,
    createdAt: recipe.createdAt,
    updatedAt: recipe.updatedAt,
    ...recipeImageFields(recipe),
    ingredients: recipe.ingredients.map((recipeIngredient) => ({
      name: titleCaseIngredientName(recipeIngredient.ingredient.name),
      normalizedName: recipeIngredient.ingredient.normalizedName,
      quantity: formatIngredientQuantity(recipeIngredient.quantity),
      unit: recipeIngredient.unit,
      brand: recipeIngredient.brand,
      modifiers: recipeIngredient.modifiers,
      packageQuantity: recipeIngredient.packageQuantity,
      packageUnit: recipeIngredient.packageUnit,
    })),
  };
}

/**
 * Rows for a recipe's ingredients. Their IDs are made here so each table can be filled with one
 * statement: a statement per ingredient made long recipes slow to save, or time out.
 */
function ingredientRows(input: RecipeInput) {
  const ingredients: Prisma.IngredientCreateManyInput[] = [];
  const recipeIngredients = input.ingredients.map((ingredient, position) => {
    const parsed = parseIngredientDetails(ingredient.name, { ...ingredient, quantity: ingredient.quantity || null });
    const ingredientId = randomUUID();
    ingredients.push({
      id: ingredientId,
      name: titleCaseIngredientName(ingredient.name),
      normalizedName: parsed.normalizedName,
    });
    return {
      ingredientId,
      position,
      // Left blank, it stays blank rather than being read out of the name.
      quantity: ingredient.quantity ? formatIngredientQuantity(parsed.quantity) : null,
      unit: parsed.unit,
      brand: parsed.brand,
      modifiers: parsed.modifiers,
      packageQuantity: parsed.packageQuantity,
      packageUnit: parsed.packageUnit,
    };
  });
  return { ingredients, recipeIngredients };
}

export class RecipeNotFoundError extends Error {
  constructor(recipeId: string) {
    super(`Recipe ${recipeId} was not found`);
    this.name = "RecipeNotFoundError";
  }
}

function isKnownPrismaError(error: unknown, code: string) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

export async function createRecipe(userId: string, input: RecipeInput) {
  const { ingredients, recipeIngredients } = ingredientRows(input);
  const [, recipe] = await prisma.$transaction([prisma.ingredient.createMany({ data: ingredients }), prisma.recipe.create({
    data: {
      userId,
      name: input.name,
      description: input.description ?? null,
      instructions: input.instructions,
      mealType: input.mealType ?? null,
      timeMinutes: input.timeMinutes ?? null,
      servings: input.servings ?? null,
      sourceUrl: input.sourceUrl ?? null,
      ingredients: {
        createMany: { data: recipeIngredients },
      },
    },
    include: recipeWithIngredients,
  })]);

  return flattenRecipe(recipe);
}

export const listedRecipeSelect = {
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
        select: {
          name: true,
          normalizedName: true,
        },
      },
    },
  },
} satisfies Prisma.RecipeSelect;

export type ListedRecipeRow = Prisma.RecipeGetPayload<{ select: typeof listedRecipeSelect }>;
export type ListedRecipe = ReturnType<typeof serializeListedRecipe>;

export function serializeListedRecipe({ ingredients, image, share, ...recipe }: ListedRecipeRow) {
  return {
    ...recipe,
    isShared: Boolean(share),
    ...recipeImageFields({ id: recipe.id, image }),
    ingredients: ingredients.map((recipeIngredient) => ({
      name: titleCaseIngredientName(recipeIngredient.ingredient.name),
      normalizedName: recipeIngredient.ingredient.normalizedName,
      quantity: formatIngredientQuantity(recipeIngredient.quantity),
      unit: recipeIngredient.unit,
      brand: recipeIngredient.brand,
      modifiers: recipeIngredient.modifiers,
      packageQuantity: recipeIngredient.packageQuantity,
      packageUnit: recipeIngredient.packageUnit,
    })),
  };
}

export async function listRecipes(userId: string) {
  const recipes = await prisma.recipe.findMany({
    where: {
      userId,
    },
    orderBy: {
      updatedAt: "desc",
    },
    select: listedRecipeSelect,
  });

  return recipes.map(serializeListedRecipe);
}

export async function getRecipeById(userId: string, id: string) {
  const recipe = await prisma.recipe.findUnique({
    where: {
      id,
      userId,
    },
    include: recipeWithIngredients,
  });

  if (!recipe) {
    throw new RecipeNotFoundError(id);
  }

  return flattenRecipe(recipe);
}

export async function updateRecipe(
  userId: string,
  id: string,
  input: RecipeInput,
) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const existingRecipe = await transaction.recipe.findUnique({
        where: {
          id,
          userId,
        },
        select: {
          ingredients: {
            select: {
              ingredientId: true,
            },
          },
        },
      });

      if (!existingRecipe) {
        throw new RecipeNotFoundError(id);
      }

      const oldIngredientIds = existingRecipe.ingredients.map(
        ({ ingredientId }) => ingredientId,
      );

      const { ingredients, recipeIngredients } = ingredientRows(input);
      await transaction.ingredient.createMany({ data: ingredients });
      const recipe = await transaction.recipe.update({
        where: {
          id,
          userId,
        },
        data: {
          name: input.name,
          description: input.description ?? null,
          instructions: input.instructions,
          mealType: input.mealType ?? null,
          timeMinutes: input.timeMinutes ?? null,
          ...(input.servings !== undefined ? { servings: input.servings } : {}),
          ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
          ingredients: {
            deleteMany: {},
            createMany: { data: recipeIngredients },
          },
        },
        include: recipeWithIngredients,
      });

      if (input.servings === null) {
        // Planned servings only make sense for a recipe with a serving yield.
        await transaction.plannedMeal.updateMany({
          where: { recipeId: id, plannedServings: { not: null } },
          data: { plannedServings: null },
        });
      }

      if (oldIngredientIds.length > 0) {
        await transaction.ingredient.deleteMany({
          where: {
            id: {
              in: oldIngredientIds,
            },
            recipes: {
              none: {},
            },
          },
        });
      }

      return flattenRecipe(recipe);
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new RecipeNotFoundError(id);
    }

    throw error;
  }
}

export async function setRecipeFavorite(userId: string, id: string, isFavorite: boolean) {
  try {
    const recipe = await prisma.recipe.update({
      where: { id, userId },
      data: { isFavorite },
      include: recipeWithIngredients,
    });
    return flattenRecipe(recipe);
  } catch (error) {
    if (isKnownPrismaError(error, "P2025")) {
      throw new RecipeNotFoundError(id);
    }
    throw error;
  }
}

export async function deleteRecipe(userId: string, id: string) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const recipe = await transaction.recipe.findUnique({
        where: {
          id,
          userId,
        },
        include: recipeWithIngredients,
      });

      if (!recipe) {
        throw new RecipeNotFoundError(id);
      }

      const ingredientIds = recipe.ingredients.map(
        ({ ingredientId }) => ingredientId,
      );

      await transaction.recipeIngredient.deleteMany({
        where: {
          recipeId: id,
        },
      });

      await transaction.recipe.delete({
        where: {
          id,
          userId,
        },
      });

      if (ingredientIds.length > 0) {
        await transaction.ingredient.deleteMany({
          where: {
            id: {
              in: ingredientIds,
            },
            recipes: {
              none: {},
            },
          },
        });
      }

      return flattenRecipe(recipe);
    });
  } catch (error) {
    if (isKnownPrismaError(error, "P2025")) {
      throw new RecipeNotFoundError(id);
    }

    throw error;
  }
}
