import { homeMealSlots, type HomeResponse } from "@pantry/shared/home";

import { calculateRecipeRecommendations, indexPantry } from "@/lib/grocery-list";
import { addCalendarDays, calendarDayOffset } from "@/lib/calendar-date";
import { isMealSlot } from "@/lib/meal-slots";
import { listGroceryLists } from "@/services/named-grocery-list-service";
import { listPantryItems } from "@/services/pantry-item-service";
import { listRecipes } from "@/services/recipe-service";
import { summarizeRecipe } from "@/services/recipe-summary-service";
import { getWeeklyPlan } from "@/services/weekly-plan-service";

const EXPIRING_DAYS = 3;
const MAX_EXPIRING = 6;
const MAX_RECOMMENDATIONS = 4;

/** Everything the Home screen shows for one calendar day, in a single small response. */
export async function getHome(userId: string, date: string): Promise<HomeResponse> {
  const todayOffset = calendarDayOffset(date);
  const [recipes, pantryItems, plan, lists] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
    getWeeklyPlan(userId, addCalendarDays(date, -todayOffset)),
    listGroceryLists(userId),
  ]);
  const pantry = indexPantry(pantryItems);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const slotOrder = (slot: string | null) =>
    isMealSlot(slot) ? homeMealSlots.indexOf(slot) : homeMealSlots.length;
  const plannedToday = (plan?.meals ?? []).filter((meal) => meal.dayOffset === todayOffset)
    .sort((left, right) => slotOrder(left.mealSlot) - slotOrder(right.mealSlot) || left.position - right.position);
  const plannedIds = new Set(plannedToday.map((meal) => meal.recipeId));
  const matches = calculateRecipeRecommendations(recipes, pantry, [], new Set<string>());
  const recommendations = matches.filter(({ recipe }) => !plannedIds.has(recipe.id)).slice(0, MAX_RECOMMENDATIONS);
  const lastExpiringDate = addCalendarDays(date, EXPIRING_DAYS);
  const list = lists[0];

  return {
    pantryCount: pantryItems.length,
    recipeCount: recipes.length,
    todayMeals: plannedToday.map((meal) => {
      const recipe = recipeById.get(meal.recipeId);
      return {
        id: meal.id,
        mealSlot: isMealSlot(meal.mealSlot) ? meal.mealSlot : null,
        plannedServings: meal.plannedServings,
        cookedMealId: meal.cookedMealId,
        recipe: recipe ? summarizeRecipe(recipe, pantry) : null,
      };
    }),
    recommendations: recommendations.map(({ recipe, pantryCoveredNames, total }) => ({
      recipe: summarizeRecipe(recipe, pantry),
      coveredCount: pantryCoveredNames.length,
      total,
    })),
    hasOnlyPlannedMatches: matches.length > 0 && recommendations.length === 0,
    expiring: pantryItems.filter((item) => item.expiresOn !== null && item.expiresOn <= lastExpiringDate)
      .sort((left, right) => left.expiresOn!.localeCompare(right.expiresOn!))
      .slice(0, MAX_EXPIRING)
      .map((item) => ({ ...item, updatedAt: item.updatedAt.toISOString() })),
    groceryList: list ? { ...list, updatedAt: list.updatedAt.toISOString() } : null,
  };
}
