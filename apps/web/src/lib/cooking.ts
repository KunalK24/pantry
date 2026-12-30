import {
  add,
  compare,
  divide,
  formatExactQuantity,
  formatIngredientQuantity,
  ingredientAmount,
  ingredientName,
  isStapleName,
  measurementUnits,
  multiplyRational,
  normalizeUnit,
  ordinaryRecipeWater,
  packageUnits,
  rational,
  subtract,
  type PantryItemForGroceryList,
  type RationalMultiplier,
  type RecipeForGroceryList,
} from "@/lib/grocery-list";

export type CookingPantryItem = PantryItemForGroceryList & { expiresOn: string | null };
export type PantryAmount = { quantity: string | null; unit: string | null };

export type CookingPreviewItem = {
  pantryItemId: string;
  name: string;
  quantity: string | null;
  unit: string | null;
  expiresOn: string | null;
  /** What should be left after cooking, or null when the amounts cannot be compared. */
  remaining: { quantity: string; unit: string | null } | null;
};

type Amount = NonNullable<ReturnType<typeof ingredientAmount>>;
type Lot = { item: CookingPantryItem; amount: Amount | null; count: RationalMultiplier | null; isUsed: boolean };

const ZERO = { numerator: BigInt(0), denominator: BigInt(1) };
const MAX_EXACT_DENOMINATOR = BigInt(8);

/** How much of the amount's base unit one counted pantry unit holds. */
function amountPerCount(amount: Amount): RationalMultiplier {
  return amount.package ? amount.package.size : amount.displayFactor;
}

/** How much of the recipe amount one counted pantry unit covers, or null if they cannot be compared. */
function coveragePerCount(needed: Amount, stock: Amount, stockUnit: string): RationalMultiplier | null {
  if (needed.normalizedUnit === stock.normalizedUnit) {
    return amountPerCount(stock);
  }
  if (packageUnits.has(needed.normalizedUnit) && needed.normalizedUnit === stockUnit) {
    return { numerator: BigInt(1), denominator: BigInt(1) };
  }
  if (needed.package && !stock.package && needed.package.unit === stockUnit) {
    return needed.package.size;
  }
  return null;
}

function roundToFraction(value: RationalMultiplier, parts: bigint): RationalMultiplier {
  const doubled = value.numerator * parts * BigInt(2) + value.denominator;
  const rounded = doubled / (value.denominator * BigInt(2));
  return rational(rounded > BigInt(0) ? rounded : BigInt(1), parts)!;
}

/** Write a remaining count the way a person would, such as 700 g instead of 7/10 kg. */
function formatRemaining(count: RationalMultiplier, item: PantryAmount): { quantity: string; unit: string | null } {
  const unit = normalizeUnit(item.unit);
  const measurement = measurementUnits.get(unit);
  const isGramOrMilliliter = measurement?.factor === "1";
  const isKilogramOrLiter = measurement?.factor === "1000";

  if (count.denominator === BigInt(1) || (isKilogramOrLiter && count.denominator <= BigInt(4))) {
    return { quantity: formatExactQuantity(count), unit: item.unit };
  }
  if (measurement && isKilogramOrLiter) {
    const small = multiplyRational(count, { numerator: BigInt(1000), denominator: BigInt(1) });
    return { quantity: formatExactQuantity(roundToFraction(small, BigInt(1))), unit: measurement.dimension };
  }
  if (isGramOrMilliliter) {
    return { quantity: formatExactQuantity(roundToFraction(count, BigInt(1))), unit: item.unit };
  }
  const readable = count.denominator <= MAX_EXACT_DENOMINATOR ? count : roundToFraction(count, MAX_EXACT_DENOMINATOR);
  return { quantity: formatExactQuantity(readable), unit: item.unit };
}

function toLot(item: CookingPantryItem): Lot {
  const amount = ingredientAmount(item);
  const count = amount ? divide(amount.quantity, amountPerCount(amount)) : null;
  return { item, amount, count, isUsed: false };
}

/** Use the stock that expires first. Items without a date go last. */
function compareExpiry(left: Lot, right: Lot): number {
  return (left.item.expiresOn ?? "9999-12-31").localeCompare(right.item.expiresOn ?? "9999-12-31");
}

/** Work out what cooking a recipe leaves in the pantry, without guessing between units. */
export function calculateCookingPreview(
  recipe: RecipeForGroceryList,
  pantryItems: CookingPantryItem[],
  multiplier: RationalMultiplier,
  staples: ReadonlySet<string> = new Set(),
): { items: CookingPreviewItem[]; missingNames: string[] } {
  const lotsByName = new Map<string, Lot[]>();
  for (const item of pantryItems) {
    const lot = toLot(item);
    if (lot.amount && compare(lot.amount.quantity, ZERO) <= 0) {
      continue;
    }
    const name = ingredientName(item).normalizedName;
    lotsByName.set(name, [...(lotsByName.get(name) ?? []), lot]);
  }

  const affectedLots = new Set<Lot>();
  const missingNames = new Set<string>();

  for (const ingredient of recipe.ingredients) {
    const { normalizedName, displayName } = ingredientName(ingredient);
    if (ordinaryRecipeWater.test(normalizedName)) {
      continue;
    }
    const lots = (lotsByName.get(normalizedName) ?? []).toSorted(compareExpiry);
    if (lots.length === 0) {
      // A staple without a pantry item was assumed to be there, so there is nothing to report or subtract.
      if (!isStapleName(normalizedName, staples)) {
        missingNames.add(displayName);
      }
      continue;
    }

    const needed = ingredientAmount(ingredient, true);
    let shortage = needed ? multiplyRational(needed.quantity, multiplier) : null;
    const uncomparable: Lot[] = [];

    for (const lot of lots) {
      const coverage = needed && lot.amount ? coveragePerCount(needed, lot.amount, normalizeUnit(lot.item.unit)) : null;
      if (!coverage || !lot.count || !shortage) {
        uncomparable.push(lot);
        continue;
      }
      if (compare(shortage, ZERO) <= 0 || compare(lot.count, ZERO) <= 0) {
        continue;
      }
      const wanted = divide(shortage, coverage);
      const used = compare(wanted, lot.count) < 0 ? wanted : lot.count;
      lot.count = subtract(lot.count, used);
      lot.isUsed = true;
      shortage = subtract(shortage, multiplyRational(used, coverage));
      affectedLots.add(lot);
    }

    if (!shortage || compare(shortage, ZERO) > 0) {
      uncomparable.forEach((lot) => affectedLots.add(lot));
    }
  }

  return {
    items: [...affectedLots].map(({ item, count, isUsed }) => ({
      pantryItemId: item.id,
      name: item.name,
      quantity: formatIngredientQuantity(item.quantity, item.unit),
      unit: item.unit,
      expiresOn: item.expiresOn,
      remaining: isUsed && count ? formatRemaining(count, item) : null,
    })),
    missingNames: [...missingNames],
  };
}

export function isZeroQuantity(quantity: string): boolean {
  const amount = ingredientAmount({ id: "", name: "", quantity, unit: null });
  return amount !== null && compare(amount.quantity, ZERO) === 0;
}

/** Whether an amount is a valid "what is left" for a pantry item: comparable and not more than before. */
export function isValidRemainingAmount(
  item: PantryItemForGroceryList,
  remaining: { quantity: string; unit: string | null },
): boolean {
  if (isZeroQuantity(remaining.quantity)) {
    return true;
  }
  const before = ingredientAmount(item);
  const after = ingredientAmount({ ...item, ...remaining });
  return before !== null && after !== null &&
    before.normalizedUnit === after.normalizedUnit && compare(after.quantity, before.quantity) <= 0;
}

/** Give back what cooking used, keeping any later change to the item. Null when that cannot be worked out. */
export function restorePantryAmount(
  current: PantryItemForGroceryList,
  before: PantryItemForGroceryList,
  after: PantryAmount,
): PantryAmount | null {
  if (current.quantity === after.quantity && current.unit === after.unit) {
    return { quantity: before.quantity, unit: before.unit };
  }
  const currentAmount = ingredientAmount(current);
  const beforeAmount = ingredientAmount(before);
  const afterAmount = ingredientAmount({ ...before, ...after });
  if (!currentAmount || !beforeAmount || !afterAmount ||
    currentAmount.normalizedUnit !== beforeAmount.normalizedUnit ||
    afterAmount.normalizedUnit !== beforeAmount.normalizedUnit) {
    return null;
  }
  const used = subtract(beforeAmount.quantity, afterAmount.quantity);
  const restored = divide(add(currentAmount.quantity, used), amountPerCount(beforeAmount));
  return formatRemaining(restored, before);
}
