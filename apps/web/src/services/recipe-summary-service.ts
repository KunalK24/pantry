import { recipeMealTypes, type RecipeSummary, type RecipeSummaryPage } from "@pantry/shared/recipe";

import { Prisma } from "@/generated/prisma/client";
import { indexPantry, summarizeRecipeAvailability, type PantryIndex } from "@/lib/grocery-list";
import { decodePageCursor, encodePageCursor, InvalidPageCursorError, takePage } from "@/lib/page-cursor";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";
import { escapeLikePattern } from "@/lib/search-text";
import type { RecipeSummaryQuery } from "@/schemas/list-page";
import { listPantryItems } from "@/services/pantry-item-service";
import { listedRecipeSelect, serializeListedRecipe, type ListedRecipe } from "@/services/recipe-service";
import { getStapleNames } from "@/services/staple-service";

async function getPantryIndex(userId: string): Promise<PantryIndex> {
  const [pantryItems, staples] = await Promise.all([listPantryItems(userId), getStapleNames(userId)]);
  return indexPantry(pantryItems, staples);
}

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
    ...notHeld,
    ...(mealType ? { mealType } : {}),
    ...(favorite ? { isFavorite: true } : {}),
    ...(shared ? { share: { isNot: null } } : {}),
    ...recipeSearchFilter(q),
  };
}

// Newest first, then by ID so recipes saved in the same moment keep one order.
const pageKey = (recipe: { id: string; updatedAt: Date }) => [-recipe.updatedAt.getTime(), recipe.id];

/** Recipes that come after the last one on the previous page. */
function afterCursor(cursor: string): Prisma.RecipeWhereInput {
  const [time, id] = decodePageCursor(cursor, [0, ""]);
  const updatedAt = new Date(-Number(time));
  if (Number.isNaN(updatedAt.getTime())) {
    throw new InvalidPageCursorError();
  }
  return { OR: [{ updatedAt: { lt: updatedAt } }, { updatedAt, id: { gt: String(id) } }] };
}

/** Recipe cards with pantry availability. Without a limit, returns every match. */
export async function listRecipeSummaries(userId: string, query: RecipeSummaryQuery): Promise<RecipeSummaryPage> {
  const where = recipeFilter(userId, query);

  if (query.ready || !query.limit) {
    // Availability depends on every ingredient, so "ready" cannot be filtered in the database.
    const [pantry, rows] = await Promise.all([
      getPantryIndex(userId),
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

  const after = query.cursor ? afterCursor(query.cursor) : null;
  const [pantry, total, rows] = await Promise.all([
    getPantryIndex(userId),
    prisma.recipe.count({ where }),
    prisma.recipe.findMany({
      where: after ? { AND: [where, after] } : where,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      // One more than the page holds shows whether another page follows.
      take: query.limit + 1,
      select: listedRecipeSelect,
    }),
  ]);
  const page = rows.slice(0, query.limit);
  return {
    recipes: page.map((row) => summarizeRecipe(serializeListedRecipe(row), pantry)),
    nextCursor: rows.length > page.length ? encodePageCursor(pageKey(page[page.length - 1])) : null,
    total,
  };
}
