import type { RecipeMealType, RecipeSummaryPage } from "@pantry/shared/recipe";

export const recipesOf = (page: RecipeSummaryPage) => page.recipes;

/** Address of a filtered recipe list. Search covers names, descriptions, and ingredients. */
export function recipeListPath({ query = "", mealType = null, favorite = false, shared = false, ready = false }: {
  query?: string; mealType?: RecipeMealType | null; favorite?: boolean; shared?: boolean; ready?: boolean;
} = {}): `/${string}` {
  const term = query.trim();
  return `/api/recipes?view=summary${term ? `&q=${encodeURIComponent(term)}` : ""}${mealType ? `&mealType=${mealType}` : ""}${favorite ? "&favorite=true" : ""}${shared ? "&shared=true" : ""}${ready ? "&ready=true" : ""}`;
}

export function formatMealType(mealType: RecipeMealType | null): string | null {
  return mealType ? `${mealType[0].toUpperCase()}${mealType.slice(1)}` : null;
}
