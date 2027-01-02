import { randomUUID } from "node:crypto";

import { maxRecipeNotes, type RecipeNoteChange } from "@pantry/shared/recipe";

import { assertContentAllowed, recipeContent } from "@/lib/content-filter";
import { prisma } from "@/lib/prisma";
import { parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { notHeld } from "@/lib/report-evidence";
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
    notes: recipe.notes,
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

/** `savedFromRecipeId` marks a copy of a recipe from Pantry’s collection. */
export async function createRecipe(userId: string, input: RecipeInput, savedFromRecipeId: string | null = null) {
  await assertContentAllowed(recipeContent(input));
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
      ...(savedFromRecipeId ? { savedFromRecipeId } : {}),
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
      ...notHeld,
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
      ...notHeld,
    },
    include: recipeWithIngredients,
  });

  if (!recipe) {
    throw new RecipeNotFoundError(id);
  }

  return flattenRecipe(recipe);
}

/** Removes a recipe's ingredients in one statement, keeping any that another recipe uses. */
async function removeIngredients(transaction: Prisma.TransactionClient, recipeId: string) {
  await transaction.$executeRaw`
    WITH removed AS (
      DELETE FROM "RecipeIngredient" WHERE "recipeId" = ${recipeId} RETURNING "ingredientId"
    )
    DELETE FROM "Ingredient" i
    WHERE i."id" IN (SELECT "ingredientId" FROM removed)
      AND NOT EXISTS (
        SELECT 1 FROM "RecipeIngredient" other
        WHERE other."ingredientId" = i."id" AND other."recipeId" <> ${recipeId}
      )`;
}

export async function updateRecipe(
  userId: string,
  id: string,
  input: RecipeInput,
) {
  await assertContentAllowed(recipeContent(input), async () => recipeContent(await getRecipeById(userId, id)));
  try {
    return await prisma.$transaction(async (transaction) => {
      // Fails for a recipe that is gone or someone else's before anything else changes.
      await transaction.recipe.update({
        where: {
          id,
          userId,
          ...notHeld,
        },
        data: {
          name: input.name,
          description: input.description ?? null,
          instructions: input.instructions,
          mealType: input.mealType ?? null,
          timeMinutes: input.timeMinutes ?? null,
          ...(input.servings !== undefined ? { servings: input.servings } : {}),
          ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
        },
        select: { id: true },
      });

      const { ingredients, recipeIngredients } = ingredientRows(input);
      await removeIngredients(transaction, id);
      await transaction.ingredient.createMany({ data: ingredients });
      await transaction.recipeIngredient.createMany({
        data: recipeIngredients.map((ingredient) => ({ recipeId: id, ...ingredient })),
      });

      if (input.servings === null) {
        // Planned servings only make sense for a recipe with a serving yield.
        await transaction.plannedMeal.updateMany({
          where: { recipeId: id, plannedServings: { not: null } },
          data: { plannedServings: null },
        });
      }

      return flattenRecipe(await transaction.recipe.findUniqueOrThrow({ where: { id }, include: recipeWithIngredients }));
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

export function setRecipeFavorite(userId: string, id: string, isFavorite: boolean) {
  return patchRecipe(userId, id, { isFavorite });
}

/** The notes are not as the person last saw them. Its message is shown to them. */
export class RecipeNoteError extends Error {
  constructor(message = "This note was changed somewhere else. Open the recipe again to see it.") {
    super(message);
    this.name = "RecipeNoteError";
  }
}

/** Adds, rewrites or removes one of the owner's private notes, and leaves the others alone. */
export async function changeRecipeNote(userId: string, id: string, { before, after }: RecipeNoteChange) {
  await assertContentAllowed([{ kind: "text", text: after }], async () => [{ kind: "text", text: before }]);
  const { notes } = await getRecipeById(userId, id);
  if (before === null && notes.length >= maxRecipeNotes) {
    throw new RecipeNoteError(`A recipe can have up to ${maxRecipeNotes} notes.`);
  }
  const index = before === null ? notes.length : notes.indexOf(before);
  if (index < 0) {
    throw new RecipeNoteError();
  }
  try {
    const recipe = await prisma.recipe.update({
      // Only when nothing has changed since the notes were read.
      where: { id, userId, ...notHeld, notes: { equals: notes } },
      data: { notes: notes.toSpliced(index, 1, ...(after === null ? [] : [after])) },
      include: recipeWithIngredients,
    });
    return flattenRecipe(recipe);
  } catch (error) {
    if (isKnownPrismaError(error, "P2025")) {
      throw new RecipeNoteError();
    }
    throw error;
  }
}

async function patchRecipe(userId: string, id: string, data: { isFavorite: boolean }) {
  try {
    const recipe = await prisma.recipe.update({
      where: { id, userId, ...notHeld },
      data,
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
          ...notHeld,
        },
        include: recipeWithIngredients,
      });

      if (!recipe) {
        throw new RecipeNotFoundError(id);
      }

      await removeIngredients(transaction, id);
      await transaction.recipe.delete({
        where: {
          id,
          userId,
        },
      });

      return flattenRecipe(recipe);
    });
  } catch (error) {
    if (isKnownPrismaError(error, "P2025")) {
      throw new RecipeNotFoundError(id);
    }

    throw error;
  }
}
