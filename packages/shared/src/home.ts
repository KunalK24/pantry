import { isFriendRecipeSummary, type FriendRecipeSummary } from "./friends";
import { isGroceryListSummary, type GroceryListSummary } from "./grocery";
import { isCount, isObject, isServings } from "./guards";
import { isPantryItem, type PantryItem } from "./pantry";
import { isRecipeSummary, type RecipeSummary } from "./recipe";
import { isHomeSimpleMeal, type HomeSimpleMeal } from "./simple-meal";

export const homeMealSlots = ["breakfast", "lunch", "dinner", "snacks"] as const;

export type HomeMeal = {
  id: string;
  mealSlot: (typeof homeMealSlots)[number] | null;
  plannedServings: number | null;
  cookedMealId: string | null;
  /** Null when the planned recipe no longer exists. */
  recipe: RecipeSummary | null;
};

export type HomeGroceryList = GroceryListSummary & {
  /** Items to buy after recalculating from today's recipes and pantry, as the web Groceries page shows them. */
  toBuyCount: number;
  /** Items to buy as last saved, as the mobile Groceries tab shows them. */
  savedToBuyCount: number;
};

export type HomeResponse = {
  pantryCount: number;
  recipeCount: number;
  todayMeals: HomeMeal[];
  /** Today's meals without a recipe. Kept apart so older apps, which expect a recipe, ignore them. Missing from older servers. */
  todaySimpleMeals?: HomeSimpleMeal[];
  recommendations: { recipe: RecipeSummary; coveredCount: number; total: number }[];
  /** Friends' recipes that match your pantry, without those in `friends`. Kept apart from your own so older apps ignore them. Missing from older servers. */
  friendRecommendations?: FriendRecipeSummary[];
  /** Recipes from Pantry’s own collection that match your pantry and you have not saved. Missing from older servers. */
  bankRecommendations?: RecipeSummary[];
  /** Recipes that reached you from friends in the last week, newest first. Missing from older servers, or when it could not load. */
  friends?: { hasFriends: boolean; recipes: FriendRecipeSummary[] };
  /** True when every pantry match is already planned for today. */
  hasOnlyPlannedMatches: boolean;
  /** Expired items, then items expiring in the next three days, each soonest first. Split them with `splitExpiring`. */
  expiring: PantryItem[];
  groceryList: HomeGroceryList | null;
};

const MAX_IDEAS = 4;
const MAX_FRIEND_IDEAS = 2;

/** What "Cook from your pantry" shows: your own recipes first, then one friend's, or two when there is room. */
export function pantryIdeas({ recommendations, friendRecommendations = [], bankRecommendations = [] }: Pick<HomeResponse, "recommendations" | "friendRecommendations" | "bankRecommendations">) {
  const friendCount = Math.min(friendRecommendations.length, MAX_FRIEND_IDEAS, Math.max(1, MAX_IDEAS - recommendations.length));
  const own = recommendations.slice(0, MAX_IDEAS - friendCount);
  // Pantry’s own collection only fills the places nobody else’s recipes need.
  return { own, friends: friendRecommendations.slice(0, friendCount), bank: bankRecommendations.slice(0, MAX_IDEAS - own.length - friendCount) };
}

/** Why "Cook from your pantry" has nothing to show, and where to go next. */
export function emptyIdeas({ pantryCount, recipeCount, hasOnlyPlannedMatches }: Pick<HomeResponse, "pantryCount" | "recipeCount" | "hasOnlyPlannedMatches">): { message: string; next: "recipes" | "bank" | "pantry" } {
  if (hasOnlyPlannedMatches) return { message: "Everything your pantry matches is already on today’s plan.", next: "recipes" };
  if (pantryCount === 0) return { message: "Add what you have at home to see what you can make.", next: "pantry" };
  if (recipeCount === 0) return { message: "Nothing matches your pantry yet. Look through our recipe ideas, or add your own.", next: "bank" };
  return { message: "You don’t have more than half the ingredients for any recipe yet. Try adding more to your pantry.", next: "pantry" };
}

/** Everything planned for today, from breakfast to snacks, with meals that have no slot last. */
export function todayPlan({ todayMeals, todaySimpleMeals = [] }: Pick<HomeResponse, "todayMeals" | "todaySimpleMeals">) {
  const order = ({ mealSlot }: { mealSlot: HomeMeal["mealSlot"] }) => mealSlot ? homeMealSlots.indexOf(mealSlot) : homeMealSlots.length;
  return [
    ...todayMeals.map((meal) => ({ ...meal, simple: null })),
    ...todaySimpleMeals.map((meal) => ({ id: meal.id, mealSlot: meal.mealSlot, simple: meal })),
  ].sort((left, right) => order(left) - order(right));
}

/** `today` is the local calendar day, such as "2026-12-24". An item is still good on its expiry date. */
export function splitExpiring(items: readonly PantryItem[], today: string) {
  const isExpired = ({ expiresOn }: PantryItem) => expiresOn !== null && expiresOn < today;
  return { expired: items.filter(isExpired), useSoon: items.filter((item) => !isExpired(item)) };
}

function isHomeMeal(value: unknown): value is HomeMeal {
  return isObject(value) && typeof value.id === "string" &&
    (value.mealSlot === null || homeMealSlots.some((slot) => slot === value.mealSlot)) &&
    (value.plannedServings === null || isServings(value.plannedServings)) &&
    (value.cookedMealId === null || typeof value.cookedMealId === "string") &&
    (value.recipe === null || isRecipeSummary(value.recipe));
}

function isHomeGroceryList(value: unknown): value is HomeGroceryList {
  return isObject(value) && isCount(value.toBuyCount) && isCount(value.savedToBuyCount) && isGroceryListSummary(value);
}

function isHomeFriends(value: unknown): value is NonNullable<HomeResponse["friends"]> {
  return isObject(value) &&
    typeof value.hasFriends === "boolean" && Array.isArray(value.recipes) && value.recipes.every(isFriendRecipeSummary);
}

export function isHomeResponse(value: unknown): value is HomeResponse {
  return isObject(value) && isCount(value.pantryCount) && isCount(value.recipeCount) &&
    Array.isArray(value.todayMeals) && value.todayMeals.every(isHomeMeal) &&
    (value.todaySimpleMeals === undefined || (Array.isArray(value.todaySimpleMeals) && value.todaySimpleMeals.every(isHomeSimpleMeal))) &&
    Array.isArray(value.recommendations) && value.recommendations.every((match) =>
      isObject(match) && isRecipeSummary(match.recipe) && isCount(match.coveredCount) && isCount(match.total)) &&
    (value.friendRecommendations === undefined || (Array.isArray(value.friendRecommendations) && value.friendRecommendations.every(isFriendRecipeSummary))) &&
    (value.bankRecommendations === undefined || (Array.isArray(value.bankRecommendations) && value.bankRecommendations.every(isRecipeSummary))) &&
    (value.friends === undefined || isHomeFriends(value.friends)) &&
    typeof value.hasOnlyPlannedMatches === "boolean" &&
    Array.isArray(value.expiring) && value.expiring.every(isPantryItem) &&
    (value.groceryList === null || isHomeGroceryList(value.groceryList));
}
