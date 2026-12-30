import type { IngredientAvailabilityResponse } from "@pantry/shared/recipe";

import { calculateIngredientAvailability, calculateRecipeAvailability, calculateRecipeRecommendations, indexPantry } from "@/lib/grocery-list";
import { listPantryItems } from "@/services/pantry-item-service";
import { getRecipeById, listRecipes } from "@/services/recipe-service";
import { getStapleNames } from "@/services/staple-service";

export async function listPantryRecipeRecommendations(userId: string) {
  const [recipes, pantryItems, staples] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
    getStapleNames(userId),
  ]);
  const pantry = indexPantry(pantryItems, staples);

  const recommendations = calculateRecipeRecommendations(recipes, pantry, [], new Set<string>())
    .map(({ recipe, pantryCoveredNames, tentativePantryNames, assumedNames, missingNames, total }) => ({
      recipeId: recipe.id,
      name: recipe.name,
      pantryCoveredNames,
      ...(tentativePantryNames ? { tentativePantryNames } : {}),
      ...(assumedNames ? { assumedNames } : {}),
      missingNames,
      total,
    }));
  const ingredientAvailabilityByRecipe = Object.fromEntries(
    recipes.map((recipe) => [recipe.id, calculateIngredientAvailability(recipe, pantry)]),
  );
  return {
    pantryCount: pantryItems.length,
    recipeCount: recipes.length,
    recommendations,
    ingredientAvailabilityByRecipe,
  };
}

export async function getRecipeIngredientAvailability(userId: string, recipeId: string): Promise<IngredientAvailabilityResponse> {
  const [recipe, pantryItems, staples] = await Promise.all([
    getRecipeById(userId, recipeId),
    listPantryItems(userId),
    getStapleNames(userId),
  ]);
  const pantry = indexPantry(pantryItems, staples);
  const { available, total } = calculateRecipeAvailability(recipe, pantry);
  return { ingredients: calculateIngredientAvailability(recipe, pantry), available, total };
}
