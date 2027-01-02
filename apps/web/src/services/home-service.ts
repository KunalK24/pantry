import { groceryToBuyCount, selectedPantryItemIds } from "@pantry/shared/grocery";
import { homeMealSlots, splitExpiring, type HomeGroceryList, type HomeResponse } from "@pantry/shared/home";

import { calculateRecipeRecommendations, indexPantry, summarizeRecipeAvailability } from "@/lib/grocery-list";
import { addCalendarDays, calendarDayOffset } from "@/lib/calendar-date";
import { logger } from "@/lib/logger";
import { isMealSlot } from "@/lib/meal-slots";
import { simpleMealRecipe } from "@/lib/simple-meal";
import { buildGroceryListPreview, getImportedSimpleMeals, GroceryListPreviewLimitError, GroceryListPreviewReferenceError } from "@/services/grocery-list-preview-service";
import { listFriendDates } from "@/services/friend-service";
import { listUnsavedBankRecipes } from "@/services/recipe-bank-service";
import { listUnsavedFriendRecipes } from "@/services/shared-recipe-service";
import { getLatestGroceryList } from "@/services/named-grocery-list-service";
import { listPantryItems } from "@/services/pantry-item-service";
import { listRecipes } from "@/services/recipe-service";
import { summarizeRecipe } from "@/services/recipe-summary-service";
import { getStapleNames } from "@/services/staple-service";
import { getWeeklyPlan } from "@/services/weekly-plan-service";

const EXPIRING_DAYS = 3;
/** For each of expired and expiring soon, so a pile of old food cannot hide what still needs using. */
const MAX_EXPIRING = 6;
const MAX_RECOMMENDATIONS = 4;
const MAX_FRIEND_RECOMMENDATIONS = 2;
const MAX_BANK_RECOMMENDATIONS = 4;
const MAX_NEW_FROM_FRIENDS = 4;
const NEW_FROM_FRIENDS_MS = 7 * 24 * 60 * 60 * 1000;

type SavedGroceryList = NonNullable<Awaited<ReturnType<typeof getLatestGroceryList>>>;

function summarizeGroceryList(
  list: SavedGroceryList,
  recipes: Parameters<typeof buildGroceryListPreview>[1],
  pantryItems: Parameters<typeof buildGroceryListPreview>[2],
  staples: ReadonlySet<string>,
  simpleMeals: Parameters<typeof buildGroceryListPreview>[5],
): HomeGroceryList {
  const savedToBuyCount = groceryToBuyCount(list.items);
  let toBuyCount = savedToBuyCount;
  try {
    toBuyCount = groceryToBuyCount(buildGroceryListPreview(list, recipes, pantryItems, {
      recipes: list.recipes,
      selectedPantryItemIds: selectedPantryItemIds(list.items),
      importedWeeklyPlanId: list.importedWeeklyPlanId,
    }, staples, simpleMeals).snapshot.items);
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
  const [recipes, pantryItems, staples, plan, groceryList, friendDates, friendRecipes, bankRecipes] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
    getStapleNames(userId),
    getWeeklyPlan(userId, addCalendarDays(date, -todayOffset)),
    getLatestGroceryList(userId),
    // Friends are a nicety: without them the rest of Home still works.
    listFriendDates(userId).catch((error: unknown) => {
      logger.error("home.friends_failed", error);
      return null;
    }),
    listUnsavedFriendRecipes(userId).catch((error: unknown) => {
      logger.error("home.friend_recipes_failed", error);
      return [];
    }),
    listUnsavedBankRecipes(userId).catch((error: unknown) => {
      logger.error("home.recipe_bank_failed", error);
      return [];
    }),
  ]);
  const importedSimpleMeals = await getImportedSimpleMeals(userId, groceryList?.importedWeeklyPlanId ?? null);
  const pantry = indexPantry(pantryItems, staples);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const slotOrder = (slot: string | null) =>
    isMealSlot(slot) ? homeMealSlots.indexOf(slot) : homeMealSlots.length;
  const plannedToday = (plan?.meals ?? []).filter((meal) => meal.dayOffset === todayOffset)
    .sort((left, right) => slotOrder(left.mealSlot) - slotOrder(right.mealSlot) || left.position - right.position);
  const plannedIds = new Set(plannedToday.map((meal) => meal.recipeId));
  // Suggest only recipes with more than half of their ingredients on hand.
  const pantryMatches = <T extends (typeof recipes)[number]>(candidates: T[]) =>
    calculateRecipeRecommendations(candidates, pantry, [], new Set<string>())
      .filter(({ pantryCoveredNames, total }) => pantryCoveredNames.length * 2 > total);
  const toFriendSummary = (recipe: (typeof friendRecipes)[number]) =>
    ({ ...summarizeRecipe(recipe, pantry), owner: recipe.owner, isNew: recipe.isNew });
  // A new friend's older recipes are new to you too, so either date counts.
  const weekAgo = Date.now() - NEW_FROM_FRIENDS_MS;
  const newFromFriends = !friendDates ? [] : friendRecipes.filter(({ owner, sharedAt }) =>
    Math.max(sharedAt.getTime(), friendDates.get(owner.id)?.getTime() ?? 0) > weekAgo).slice(0, MAX_NEW_FROM_FRIENDS);
  const matches = pantryMatches(recipes);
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
    todaySimpleMeals: (plan?.simpleMeals ?? []).filter((meal) => meal.dayOffset === todayOffset)
      .map(({ id, mealSlot, name, ingredients, cookedMealId }) => ({
        id, mealSlot, name, ingredients, cookedMealId,
        availability: summarizeRecipeAvailability(simpleMealRecipe({ id, name, ingredients }), pantry),
      })),
    recommendations: recommendations.map(({ recipe, pantryCoveredNames, total }) => ({
      recipe: summarizeRecipe(recipe, pantry),
      coveredCount: pantryCoveredNames.length,
      total,
    })),
    friendRecommendations: pantryMatches(friendRecipes.filter((recipe) => !newFromFriends.includes(recipe))).slice(0, MAX_FRIEND_RECOMMENDATIONS)
      .map(({ recipe }) => toFriendSummary(recipe)),
    bankRecommendations: pantryMatches(bankRecipes).slice(0, MAX_BANK_RECOMMENDATIONS).map(({ recipe }) => summarizeRecipe(recipe, pantry)),
    friends: friendDates ? { hasFriends: friendDates.size > 0, recipes: newFromFriends.map(toFriendSummary) } : undefined,
    hasOnlyPlannedMatches: matches.length > 0 && recommendations.length === 0,
    expiring: [...expired.slice(0, MAX_EXPIRING), ...useSoon.slice(0, MAX_EXPIRING)],
    groceryList: groceryList ? summarizeGroceryList(groceryList, recipes, pantryItems, staples, importedSimpleMeals ?? []) : null,
  };
}
