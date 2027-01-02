import type { RecipeSummaryPage } from "@pantry/shared/recipe";
import { almostMissing, type BankRecipeDetail } from "@pantry/shared/recipe-bank";

import { Prisma } from "@/generated/prisma/client";
import { calculateIngredientAvailability, calculateRecipeAvailability, indexPantry } from "@/lib/grocery-list";
import { takePage } from "@/lib/page-cursor";
import { prisma } from "@/lib/prisma";
import { bankRecipes, findBankRecipe, listedBankRecipes } from "@/lib/recipe-bank";
import { avoidsFoods } from "@/lib/recipe-bank-avoid";
import type { BankRecipeQuery } from "@/schemas/list-page";
import { listPantryItems } from "@/services/pantry-item-service";
import { createRecipe } from "@/services/recipe-service";
import { summarizeRecipe } from "@/services/recipe-summary-service";
import { getStapleNames } from "@/services/staple-service";

export class BankRecipeNotFoundError extends Error {
  constructor() {
    super("Recipe not found");
    this.name = "BankRecipeNotFoundError";
  }
}

const savedCopy = (userId: string, savedFromRecipeId: string) => prisma.recipe.findUnique({
  where: { userId_savedFromRecipeId: { userId, savedFromRecipeId } },
  select: { id: true },
});

/** For Home: the collection without what this person has already saved. */
export async function listUnsavedBankRecipes(userId: string) {
  const saved = await prisma.recipe.findMany({
    where: { userId, savedFromRecipeId: { in: bankRecipes.map(({ id }) => id) } },
    select: { savedFromRecipeId: true },
  });
  const savedIds = new Set(saved.map(({ savedFromRecipeId }) => savedFromRecipeId));
  return listedBankRecipes.filter(({ id }) => !savedIds.has(id));
}

/** The collection, with the recipes this person has the most for first. */
export async function listBankRecipes(userId: string, query: BankRecipeQuery): Promise<RecipeSummaryPage> {
  const [pantryItems, staples] = await Promise.all([listPantryItems(userId), getStapleNames(userId)]);
  const pantry = indexPantry(pantryItems, staples);
  const words = query.q?.toLowerCase();
  const isAllowed = avoidsFoods(query.avoid ?? [], query.without ?? [], query.diet);
  const allowedIds = new Set(bankRecipes.filter(isAllowed).map(({ id }) => id));
  const matches = listedBankRecipes
    .filter(({ id }) => allowedIds.has(id))
    .filter(({ name, description, ingredients }) => !words ||
      [name, description, ...ingredients.map((ingredient) => ingredient.name)].some((text) => text?.toLowerCase().includes(words)))
    .map((recipe) => summarizeRecipe(recipe, pantry))
    .filter(({ availability: { isReady, available, total } }) =>
      query.fit === "ready" ? isReady : query.fit !== "almost" || total - available <= almostMissing);
  const page = takePage(matches, ({ id, name, availability: { available, assumed = 0, total } }) =>
    // Staples alone are not a reason to put a recipe first.
    [available > assumed ? -available / total : 0, name, id], query);
  return { recipes: page.rows, nextCursor: page.nextCursor, total: matches.length };
}

export async function getBankRecipe(userId: string, recipeId: string): Promise<BankRecipeDetail> {
  const recipe = findBankRecipe(recipeId);
  const listed = listedBankRecipes.find(({ id }) => id === recipeId);
  if (!recipe || !listed) {
    throw new BankRecipeNotFoundError();
  }
  const [pantryItems, staples, copy] = await Promise.all([listPantryItems(userId), getStapleNames(userId), savedCopy(userId, recipeId)]);
  const pantry = indexPantry(pantryItems, staples);
  const { available, total } = calculateRecipeAvailability(listed, pantry);
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    mealType: recipe.mealType,
    timeMinutes: recipe.timeMinutes,
    servings: recipe.servings,
    isFavorite: false,
    imageUrl: null,
    imageVersion: null,
    sourceUrl: recipe.sourceUrl,
    instructions: recipe.instructions,
    ingredients: listed.ingredients.map(({ name, quantity, unit, brand, modifiers, packageQuantity, packageUnit }) =>
      ({ name, quantity, unit, brand, modifiers, packageQuantity, packageUnit })),
    availability: { ingredients: calculateIngredientAvailability(listed, pantry), available, total },
    savedRecipeId: copy?.id ?? null,
  };
}

/** Copies a recipe into this person's own book. Saving it twice returns the first copy. */
export async function saveBankRecipe(userId: string, recipeId: string): Promise<string> {
  const recipe = findBankRecipe(recipeId);
  if (!recipe) {
    throw new BankRecipeNotFoundError();
  }
  const existing = await savedCopy(userId, recipeId);
  if (existing) {
    return existing.id;
  }
  try {
    const { id } = await createRecipe(userId, {
      ...recipe,
      ingredients: recipe.ingredients.map(({ quantity, unit, ...ingredient }) => ({ ...ingredient, quantity: quantity ?? "", unit: unit ?? undefined })),
    }, recipeId);
    return id;
  } catch (error) {
    // Two quick taps: the other request saved it first.
    const saved = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? await savedCopy(userId, recipeId) : null;
    if (!saved) {
      throw error;
    }
    return saved.id;
  }
}
