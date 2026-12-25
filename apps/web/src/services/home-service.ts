import { groceryToBuyCount, selectedPantryItemIds } from "@pantry/shared/grocery";
import { homeMealSlots, splitExpiring, type HomeGroceryList, type HomeResponse } from "@pantry/shared/home";

import { calculateRecipeRecommendations, indexPantry } from "@/lib/grocery-list";
import { addCalendarDays, calendarDayOffset } from "@/lib/calendar-date";
import { isMealSlot } from "@/lib/meal-slots";
import { buildGroceryListPreview, GroceryListPreviewLimitError, GroceryListPreviewReferenceError } from "@/services/grocery-list-preview-service";
import { getGroceryList, listGroceryLists } from "@/services/named-grocery-list-service";
import { listPantryItems } from "@/services/pantry-item-service";
import { listRecipes } from "@/services/recipe-service";
import { summarizeRecipe } from "@/services/recipe-summary-service";
import { getWeeklyPlan } from "@/services/weekly-plan-service";

const EXPIRING_DAYS = 3;
/** For each of expired and expiring soon, so a pile of old food cannot hide what still needs using. */
const MAX_EXPIRING = 6;
const MAX_RECOMMENDATIONS = 4;

type SavedGroceryList = NonNullable<Awaited<ReturnType<typeof getGroceryList>>>;

/** The list both apps open first: the one changed last. */
async function getLatestGroceryList(userId: string) {
  const [latest] = await listGroceryLists(userId);
  return latest ? getGroceryList(userId, latest.id) : null;
}

function summarizeGroceryList(
  list: SavedGroceryList,
  recipes: Parameters<typeof buildGroceryListPreview>[1],
  pantryItems: Parameters<typeof buildGroceryListPreview>[2],
): HomeGroceryList {
  const savedToBuyCount = groceryToBuyCount(list.items);
  let toBuyCount = savedToBuyCount;
  try {
    toBuyCount = groceryToBuyCount(buildGroceryListPreview(list, recipes, pantryItems, {
      recipes: list.recipes,
      selectedPantryItemIds: selectedPantryItemIds(list.items),
      importedWeeklyPlanId: list.importedWeeklyPlanId,
    }).snapshot.items);
  } catch (error) {
    // The Groceries page explains a list that cannot be calculated. Home still has to load.
    if (!(error instanceof GroceryListPreviewReferenceError || error instanceof GroceryListPreviewLimitError)) {
      throw error;
    }
  }
  return {
    id: list.id,
    name: list.name,
    updatedAt: list.updatedAt.toISOString(),
    itemCount: list.items.length,
    toBuyCount,
    savedToBuyCount,
  };
}

/** Everything the Home screen shows for one calendar day, in a single small response. */
export async function getHome(userId: string, date: string): Promise<HomeResponse> {
  const todayOffset = calendarDayOffset(date);
  const [recipes, pantryItems, plan, groceryList] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
    getWeeklyPlan(userId, addCalendarDays(date, -todayOffset)),
    getLatestGroceryList(userId),
  ]);
  const pantry = indexPantry(pantryItems);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const slotOrder = (slot: string | null) =>
    isMealSlot(slot) ? homeMealSlots.indexOf(slot) : homeMealSlots.length;
  const plannedToday = (plan?.meals ?? []).filter((meal) => meal.dayOffset === todayOffset)
    .sort((left, right) => slotOrder(left.mealSlot) - slotOrder(right.mealSlot) || left.position - right.position);
  const plannedIds = new Set(plannedToday.map((meal) => meal.recipeId));
  // Suggest only recipes with more than half of their ingredients on hand.
  const matches = calculateRecipeRecommendations(recipes, pantry, [], new Set<string>())
    .filter(({ pantryCoveredNames, total }) => pantryCoveredNames.length * 2 > total);
  const recommendations = matches.filter(({ recipe }) => !plannedIds.has(recipe.id)).slice(0, MAX_RECOMMENDATIONS);
  const lastExpiringDate = addCalendarDays(date, EXPIRING_DAYS);
  const { expired, useSoon } = splitExpiring(
    pantryItems.filter((item) => item.expiresOn !== null && item.expiresOn <= lastExpiringDate)
      .sort((left, right) => left.expiresOn!.localeCompare(right.expiresOn!))
      .map((item) => ({ ...item, updatedAt: item.updatedAt.toISOString() })),
    date,
  );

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
    expiring: [...expired.slice(0, MAX_EXPIRING), ...useSoon.slice(0, MAX_EXPIRING)],
    groceryList: groceryList ? summarizeGroceryList(groceryList, recipes, pantryItems) : null,
  };
}
