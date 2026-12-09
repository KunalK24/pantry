import { calculateRecipeRecommendations } from "@/lib/grocery-list";
import { listPantryItems } from "@/services/pantry-item-service";
import { listRecipes } from "@/services/recipe-service";

export async function listPantryRecipeRecommendations(userId: string) {
  const [recipes, pantryItems] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
  ]);

  const recommendations = calculateRecipeRecommendations(recipes, pantryItems, [], new Set<string>())
    .map(({ recipe, pantryCoveredNames, tentativePantryNames, missingNames, total }) => ({
      recipeId: recipe.id,
      name: recipe.name,
      pantryCoveredNames,
      ...(tentativePantryNames ? { tentativePantryNames } : {}),
      missingNames,
      total,
    }));
  return { pantryCount: pantryItems.length, recipeCount: recipes.length, recommendations };
}
