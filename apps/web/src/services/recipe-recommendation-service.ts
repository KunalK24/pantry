import { calculateIngredientAvailability, calculateRecipeRecommendations, indexPantry } from "@/lib/grocery-list";
import { listPantryItems } from "@/services/pantry-item-service";
import { getRecipeById, listRecipes } from "@/services/recipe-service";

export async function listPantryRecipeRecommendations(userId: string) {
  const [recipes, pantryItems] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
  ]);
  const pantry = indexPantry(pantryItems);

  const recommendations = calculateRecipeRecommendations(recipes, pantry, [], new Set<string>())
    .map(({ recipe, pantryCoveredNames, tentativePantryNames, missingNames, total }) => ({
      recipeId: recipe.id,
      name: recipe.name,
      pantryCoveredNames,
      ...(tentativePantryNames ? { tentativePantryNames } : {}),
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

export async function getRecipeIngredientAvailability(userId: string, recipeId: string) {
  const [recipe, pantryItems] = await Promise.all([
    getRecipeById(userId, recipeId),
    listPantryItems(userId),
  ]);
  return calculateIngredientAvailability(recipe, indexPantry(pantryItems));
}
