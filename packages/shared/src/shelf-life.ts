import { aisleFor, hasKeyword, type Aisle } from "./aisle";
import type { PantryLocation } from "./pantry";

/**
 * How many days fresh food usually keeps after buying it, stored where it normally goes. Null keeps too long to guess.
 * Raw meat, poultry and eggs follow the short end of USDA's advice. The rest are cautious estimates.
 * Checked in order, so "ground beef" comes before "beef" and "sweet potato" before "potato".
 */
const keepsForDays: Partial<Record<Aisle, { otherwise: number | null; foods: [number | null, string[]][] }>> = {
  "Meat & fish": {
    otherwise: 2,
    foods: [
      [2, ["ground", "mince", "minced", "sausage", "burger"]],
      [7, ["bacon", "tofu", "tempeh"]],
      [3, ["beef", "pork", "lamb", "steak", "brisket", "ham"]],
    ],
  },
  "Dairy & eggs": {
    otherwise: 7,
    foods: [
      [21, ["egg"]],
      [null, ["ghee"]],
      [7, ["cream cheese", "goat cheese", "cottage cheese", "ricotta", "mozzarella", "feta"]],
      [21, ["cheddar", "parmesan", "parmigiano", "pecorino", "gruyere", "provolone", "cotija", "monterey jack", "pepper jack"]],
      [14, ["cheese", "buttermilk"]],
      [30, ["butter"]],
      [10, ["yogurt", "yoghurt", "cream"]],
    ],
  },
  Bakery: { otherwise: 5, foods: [[7, ["tortilla", "bagel"]]] },
  Produce: {
    otherwise: 7,
    foods: [
      [null, ["juice"]],
      [3, ["berry", "berries", "strawberry", "strawberries", "blueberry", "blueberries", "raspberry", "raspberries", "blackberry", "blackberries", "asparagus", "corn"]],
      [60, ["garlic"]],
      [7, ["green onion", "spring onion", "scallion"]],
      [14, ["sweet potato", "potato", "carrot", "cabbage", "beet", "celery", "radish", "ginger", "lemon", "lime", "orange"]],
      [30, ["onion", "shallot", "butternut squash", "acorn squash"]],
      [21, ["apple"]],
      [5, [
        "spinach", "lettuce", "salad", "kale", "herb", "basil", "cilantro", "coriander", "parsley", "mint", "dill", "mushroom",
        "broccoli", "cauliflower", "avocado", "banana", "zucchini", "squash", "green bean", "peach", "pear", "mango",
        "melon", "watermelon", "pineapple", "tomato",
      ]],
    ],
  },
};

/** Frozen food stays safe for longer than this, but starts to lose its quality. */
const FROZEN_DAYS = 90;

/** Preserved food keeps for months, whatever it was made from. */
const preserved = /\b(dried|dry|canned|tinned|jarred|pickled|powder(ed)?|smoked|sauce|paste|soup|mix)\b/u;
/** Sold in a packet, jar or can that keeps, though the name reads like fresh food. */
const shelfStable = /\b(evaporated milk|condensed milk|coconut cream|jerky|jelly|chili crisp|split peas?|(diced|crushed) tomatoes|roasted red peppers|ginger ale|(?<!frozen )mac and cheese)\b/u;
const keepsSealed = (name: string) => preserved.test(name) || shelfStable.test(name);
const sealedUnits = new Set(["can", "cans", "tin", "tins", "jar", "jars"]);

/** Days an item usually keeps from today, or null when a guess would not help. */
export function shelfLifeDays({ name, unit, location }: { name: string; unit?: string | null; location?: string | null }): number | null {
  const normalized = name.trim().toLowerCase();
  if (keepsSealed(normalized) || sealedUnits.has(unit?.trim().toLowerCase() ?? "")) return null;
  const aisle = aisleFor(normalized);
  const fresh = keepsForDays[aisle];
  if (aisle === "Frozen" || (fresh && location?.trim().toLowerCase() === "freezer")) return FROZEN_DAYS;
  if (!fresh) return null;
  const match = fresh.foods.find(([, words]) => words.some((word) => hasKeyword(normalized, word)));
  return match ? match[0] : fresh.otherwise;
}

/** A use-by date to start from, as YYYY-MM-DD, or "" when there is no good guess. `today` is the local calendar day. */
export function estimateUseBy(item: { name: string; unit?: string | null; location?: string | null }, today: string): string {
  const days = shelfLifeDays(item);
  if (days === null) return "";
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Produce that keeps better out of the fridge. */
const keptOut = [
  "potato", "sweet potato", "onion", "shallot", "garlic", "banana", "butternut squash", "acorn squash", "pumpkin", "avocado", "tomato",
  "mango", "pineapple", "peach", "melon", "watermelon",
];
const chilledDrinks = ["orange juice", "kombucha", "cold brew"];

/** Where an item is usually kept, or null when its name does not say. */
export function usualLocation(name: string): PantryLocation | null {
  const normalized = name.trim().toLowerCase();
  const aisle = aisleFor(normalized);
  if (aisle === "Frozen") return "Freezer";
  if (keepsSealed(normalized)) return "Pantry";
  if (aisle === "Meat & fish" || aisle === "Dairy & eggs") return "Fridge";
  if (aisle === "Produce") {
    return keptOut.some((word) => hasKeyword(normalized, word)) && !hasKeyword(normalized, "green onion") ? "Pantry" : "Fridge";
  }
  if (aisle === "Drinks") return chilledDrinks.some((word) => hasKeyword(normalized, word)) ? "Fridge" : "Pantry";
  return aisle === "Other" ? null : "Pantry";
}
