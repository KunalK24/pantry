import { recipeMealTypes, type RecipeSummary, type RecipeSummaryPage } from "@pantry/shared/recipe";

import { Prisma } from "@/generated/prisma/client";
import { indexPantry, summarizeRecipeAvailability, type PantryIndex } from "@/lib/grocery-list";
import { takePage } from "@/lib/page-cursor";
import { prisma } from "@/lib/prisma";
import { escapeLikePattern } from "@/lib/search-text";
import type { RecipeSummaryQuery } from "@/schemas/list-page";
import { listPantryItems } from "@/services/pantry-item-service";
import { listedRecipeSelect, serializeListedRecipe, type ListedRecipe } from "@/services/recipe-service";

export function summarizeRecipe(recipe: ListedRecipe, pantry: PantryIndex): RecipeSummary {
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    mealType: recipeMealTypes.find((mealType) => mealType === recipe.mealType) ?? null,
    timeMinutes: recipe.timeMinutes,
    servings: recipe.servings,
    isFavorite: recipe.isFavorite,
    isShared: recipe.isShared,
    imageUrl: recipe.imageUrl,
    imageVersion: recipe.imageVersion,
    ingredientCount: recipe.ingredients.length,
    availability: summarizeRecipeAvailability(recipe, pantry),
  };
}

/** Matches a search against names, descriptions and ingredients. */
export function recipeSearchFilter(q: string | undefined): Prisma.RecipeWhereInput {
  if (!q) {
    return {};
  }
  const contains = { contains: escapeLikePattern(q), mode: "insensitive" as const };
  return { OR: [
    { name: contains },
    { description: contains },
    { ingredients: { some: { ingredient: { name: contains } } } },
  ] };
}

function recipeFilter(userId: string, { q, mealType, favorite, shared }: RecipeSummaryQuery): Prisma.RecipeWhereInput {
  return {
    userId,
    ...(mealType ? { mealType } : {}),
    ...(favorite ? { isFavorite: true } : {}),
    ...(shared ? { share: { isNot: null } } : {}),
    ...recipeSearchFilter(q),
  };
}

// Newest first, then by ID so recipes saved in the same moment keep one order.
const pageKey = (recipe: { id: string; updatedAt: Date }) => [-recipe.updatedAt.getTime(), recipe.id];

/** Recipe cards with pantry availability. Without a limit, returns every match. */
export async function listRecipeSummaries(userId: string, query: RecipeSummaryQuery): Promise<RecipeSummaryPage> {
  const where = recipeFilter(userId, query);
  const pantryRequest = listPantryItems(userId).then(indexPantry);

  if (query.ready || !query.limit) {
    // Availability depends on every ingredient, so "ready" cannot be filtered in the database.
    const [pantry, rows] = await Promise.all([
      pantryRequest,
      prisma.recipe.findMany({ where, select: listedRecipeSelect }),
    ]);
    const matches = rows.map((row) => ({
      id: row.id,
      updatedAt: row.updatedAt,
      summary: summarizeRecipe(serializeListedRecipe(row), pantry),
    })).filter(({ summary }) => !query.ready || summary.availability.isReady);
    const page = takePage(matches, pageKey, query);
    return { recipes: page.rows.map(({ summary }) => summary), nextCursor: page.nextCursor, total: matches.length };
  }

  const matches = await prisma.recipe.findMany({ where, select: { id: true, updatedAt: true } });
  const page = takePage(matches, pageKey, query);
  const [pantry, rows] = await Promise.all([
    pantryRequest,
    prisma.recipe.findMany({
      where: { userId, id: { in: page.rows.map(({ id }) => id) } },
      select: listedRecipeSelect,
    }),
  ]);
  const rowById = new Map(rows.map((row) => [row.id, row]));
  return {
    recipes: page.rows.flatMap(({ id }) => {
      const row = rowById.get(id);
      return row ? [summarizeRecipe(serializeListedRecipe(row), pantry)] : [];
    }),
    nextCursor: page.nextCursor,
    total: matches.length,
  };
}
