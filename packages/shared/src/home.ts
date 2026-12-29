import { isFriendRecipeSummary, type FriendRecipeSummary } from "./friends";
import { isGroceryListSummary, type GroceryListSummary } from "./grocery";
import { isCount, isObject, isServings } from "./guards";
import { isPantryItem, type PantryItem } from "./pantry";
import { isRecipeSummary, type RecipeSummary } from "./recipe";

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
  recommendations: { recipe: RecipeSummary; coveredCount: number; total: number }[];
  /** Friends' recipes that match your pantry. Kept apart from your own so older apps ignore them. Missing from older servers. */
  friendRecommendations?: FriendRecipeSummary[];
  /** True when every pantry match is already planned for today. */
  hasOnlyPlannedMatches: boolean;
  /** Expired items, then items expiring in the next three days, each soonest first. Split them with `splitExpiring`. */
  expiring: PantryItem[];
  groceryList: HomeGroceryList | null;
};

const MAX_IDEAS = 4;
const MAX_FRIEND_IDEAS = 2;

/** What "Cook from your pantry" shows: your own recipes first, then one friend's, or two when there is room. */
export function pantryIdeas({ recommendations, friendRecommendations = [] }: Pick<HomeResponse, "recommendations" | "friendRecommendations">) {
  const friendCount = Math.min(friendRecommendations.length, MAX_FRIEND_IDEAS, Math.max(1, MAX_IDEAS - recommendations.length));
  return { own: recommendations.slice(0, MAX_IDEAS - friendCount), friends: friendRecommendations.slice(0, friendCount) };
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

export function isHomeResponse(value: unknown): value is HomeResponse {
  return isObject(value) && isCount(value.pantryCount) && isCount(value.recipeCount) &&
    Array.isArray(value.todayMeals) && value.todayMeals.every(isHomeMeal) &&
    Array.isArray(value.recommendations) && value.recommendations.every((match) =>
      isObject(match) && isRecipeSummary(match.recipe) && isCount(match.coveredCount) && isCount(match.total)) &&
    (value.friendRecommendations === undefined || (Array.isArray(value.friendRecommendations) && value.friendRecommendations.every(isFriendRecipeSummary))) &&
    typeof value.hasOnlyPlannedMatches === "boolean" &&
    Array.isArray(value.expiring) && value.expiring.every(isPantryItem) &&
    (value.groceryList === null || isHomeGroceryList(value.groceryList));
}
