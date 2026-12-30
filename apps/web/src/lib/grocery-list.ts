import type { GroceryPreviewLine } from "@pantry/shared/grocery";
import type { IngredientAvailability, RecipeAvailabilitySummary } from "@pantry/shared/recipe";

import { identifyIngredient } from "@/lib/ingredient-identity";
import { storeProduct } from "@/lib/store-catalog";

export type RecipeForGroceryList = {
  id: string;
  name: string;
  servings?: number | null;
  ingredients: Array<{
    name: string;
    quantity: string | null;
    unit: string | null;
    normalizedName?: string;
    brand?: string | null;
    modifiers?: string[];
    packageQuantity?: string | null;
    packageUnit?: string | null;
  }>;
};

export type PantryItemForGroceryList = {
  id: string;
  name: string;
  quantity: string | null;
  unit: string | null;
  normalizedName?: string;
  brand?: string | null;
  modifiers?: string[];
  packageQuantity?: string | null;
  packageUnit?: string | null;
};

export type GroceryLineCalculation = Omit<GroceryPreviewLine, "pantryAmounts" | "pantryItemName">;

export type RecipeAvailability = {
  available: number;
  total: number;
  availableNames: string[];
  tentativeNames?: string[];
  /** The available names that count only because they are staples. */
  assumedNames?: string[];
};

export type RecipeRecommendation<TRecipe extends RecipeForGroceryList = RecipeForGroceryList> = {
  recipe: TRecipe;
  pantryCoveredNames: string[];
  tentativePantryNames?: string[];
  /** The covered names that count only because they are staples. */
  assumedNames?: string[];
  groceryOverlapNames: string[];
  missingNames: string[];
  total: number;
};

export type RationalMultiplier = {
  numerator: bigint;
  denominator: bigint;
};

type Rational = RationalMultiplier;

type ComputedRequirement = {
  normalizedName: string;
  normalizedUnit: string;
  quantity: Rational;
  /** The units recipes used, which decide how the total is written. */
  writtenUnits: WrittenUnit[];
  tentativePackages: NonNullable<IngredientAmount["package"]>[];
};

type WrittenUnit = { label: string; factor: Rational };

/** Everything the recipes need of one ingredient. */
type IngredientDemand = {
  name: string;
  normalizedName: string;
  recipeIds: Set<string>;
  requirements: Map<string, ComputedRequirement>;
  /** Amounts without a number that still say something, such as "one handful". */
  unclearAmounts: Map<string, { quantity: string; unit: string }>;
  /** Shown only when nothing else says how much to buy, such as "to taste". */
  looseAmounts: Set<string>;
  unclearWarning?: string;
};

type AmountPart = { quantity: string; unit: string; normalizedUnit: string };

type SortableGroceryLine = GroceryLineCalculation & {
  normalizedName: string;
  sourceOrder: string;
};

const ZERO = BigInt(0);
const ONE = BigInt(1);
const unresolvedQuantityWarning =
  "This amount could not be compared with pantry stock.";
const unverifiedPackageWarning =
  "Pantry package size is unknown; confirm this amount before shopping.";
export const ordinaryRecipeWater = /^(?:(?:tap|filtered|cold|hot|warm|boiling|ice|lukewarm|room[- ]temperature)\s+)*water(?:$|\s*[,()]|\s+(?:for|to|as|plus)\b)/u;

/** Amounts that leave it to the cook, so there is nothing to add up or compare. */
const looseAmount = /^(?:|(?:to|for) (?:taste|garnish|serving|serve|greasing|frying|dusting|drizzling)|as (?:needed|desired|required)|optional)$/iu;

type IngredientAmount = {
  quantity: Rational;
  normalizedUnit: string;
  displayUnit: string;
  displayFactor: Rational;
  package?: {
    count: Rational;
    unit: string;
    size: Rational;
    dimension: string;
  };
};

type GroceryIngredient = RecipeForGroceryList["ingredients"][number];
type StockIngredient = PantryItemForGroceryList;

export const packageUnits = new Map([
  ["bags", "bag"], ["bag", "bag"],
  ["bottles", "bottle"], ["bottle", "bottle"],
  ["boxes", "box"], ["box", "box"],
  ["cans", "can"], ["can", "can"],
  ["cartons", "carton"], ["carton", "carton"],
  ["jars", "jar"], ["jar", "jar"],
  ["packages", "package"], ["package", "package"],
  ["packets", "packet"], ["packet", "packet"],
  ["pouches", "pouch"], ["pouch", "pouch"],
  ["tins", "tin"], ["tin", "tin"],
]);

export const countUnits = new Map([
  ["bulbs", "bulb"], ["bulb", "bulb"],
  ["bunches", "bunch"], ["bunch", "bunch"],
  ["cloves", "clove"], ["clove", "clove"],
  ["ears", "ear"], ["ear", "ear"],
  ["handfuls", "handful"], ["handful", "handful"],
  ["heads", "head"], ["head", "head"],
  ["leaves", "leaf"], ["leaf", "leaf"],
  ["pieces", "piece"], ["piece", "piece"],
  ["slices", "slice"], ["slice", "slice"],
  ["sprigs", "sprig"], ["sprig", "sprig"],
  ["stalks", "stalk"], ["stalk", "stalk"],
  ["sticks", "stick"], ["stick", "stick"],
]);

const pluralCountUnits = new Map([...packageUnits, ...countUnits].flatMap(([word, unit]) =>
  word === unit ? [] : [[unit, word] as const]));

/** A counted unit or package in the form that goes with an amount, such as "1 bag" or "2 bags". */
export function unitFor(unit: string, isPlural: boolean): string {
  return isPlural ? pluralCountUnits.get(unit) ?? `${unit}s` : unit;
}

/** Words that count whole items, so "1/2 medium" red cabbage is half a cabbage. */
const wholeItemUnits = new Set(["small", "medium", "large", "whole", "each", "ea", "ct", "count"]);

/** Units for one whole item, so a recipe's "1/2" cabbage comes out of a pantry's "1 head". */
const wholeCountUnits = new Set(["head", "ear", "bulb"]);

// Conversion factors are exact decimal definitions in grams or milliliters.
export const measurementUnits = new Map<string, { dimension: string; factor: string }>([
  ["g", { dimension: "g", factor: "1" }],
  ["gram", { dimension: "g", factor: "1" }],
  ["grams", { dimension: "g", factor: "1" }],
  ["kg", { dimension: "g", factor: "1000" }],
  ["kilogram", { dimension: "g", factor: "1000" }],
  ["kilograms", { dimension: "g", factor: "1000" }],
  ["oz", { dimension: "g", factor: "28.349523125" }],
  ["ounce", { dimension: "g", factor: "28.349523125" }],
  ["ounces", { dimension: "g", factor: "28.349523125" }],
  ["lb", { dimension: "g", factor: "453.59237" }],
  ["lbs", { dimension: "g", factor: "453.59237" }],
  ["pound", { dimension: "g", factor: "453.59237" }],
  ["pounds", { dimension: "g", factor: "453.59237" }],
  ["ml", { dimension: "ml", factor: "1" }],
  ["milliliter", { dimension: "ml", factor: "1" }],
  ["milliliters", { dimension: "ml", factor: "1" }],
  ["l", { dimension: "ml", factor: "1000" }],
  ["liter", { dimension: "ml", factor: "1000" }],
  ["liters", { dimension: "ml", factor: "1000" }],
  ["fl oz", { dimension: "ml", factor: "29.5735295625" }],
  ["fluid ounce", { dimension: "ml", factor: "29.5735295625" }],
  ["fluid ounces", { dimension: "ml", factor: "29.5735295625" }],
  ["litre", { dimension: "ml", factor: "1000" }],
  ["litres", { dimension: "ml", factor: "1000" }],
  ["millilitre", { dimension: "ml", factor: "1" }],
  ["millilitres", { dimension: "ml", factor: "1" }],
  ["pint", { dimension: "ml", factor: "473.176473" }],
  ["pints", { dimension: "ml", factor: "473.176473" }],
  ["quart", { dimension: "ml", factor: "946.352946" }],
  ["quarts", { dimension: "ml", factor: "946.352946" }],
  ["cup", { dimension: "ml", factor: "236.5882365" }],
  ["cups", { dimension: "ml", factor: "236.5882365" }],
  ["tbsp", { dimension: "ml", factor: "14.78676478125" }],
  ["tbsps", { dimension: "ml", factor: "14.78676478125" }],
  ["tbs", { dimension: "ml", factor: "14.78676478125" }],
  ["tablespoon", { dimension: "ml", factor: "14.78676478125" }],
  ["tablespoons", { dimension: "ml", factor: "14.78676478125" }],
  ["tsp", { dimension: "ml", factor: "4.92892159375" }],
  ["tsps", { dimension: "ml", factor: "4.92892159375" }],
  ["teaspoon", { dimension: "ml", factor: "4.92892159375" }],
  ["teaspoons", { dimension: "ml", factor: "4.92892159375" }],
]);

const CUP_MILLILITERS = "236.5882365";
const POUND_GRAMS = "453.59237";

/** Milliliters in a stick of butter, which is half a cup. */
const BUTTER_STICK = "118.29411825";

/** Milliliters in each unit that a total in cups and spoons can be written from. */
const kitchenMeasures = new Map([
  ["cup", CUP_MILLILITERS], ["cups", CUP_MILLILITERS], ["stick", BUTTER_STICK],
  ...["tbsp", "tbsps", "tbs", "tablespoon", "tablespoons", "tsp", "tsps", "teaspoon", "teaspoons"]
    .map((unit) => [unit, measurementUnits.get(unit)!.factor] as const),
]);

export function normalizeGroceryText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  let a = left < ZERO ? -left : left;
  let b = right < ZERO ? -right : right;

  while (b !== ZERO) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }

  return a;
}

export function rational(numerator: bigint, denominator: bigint): Rational | null {
  if (denominator === ZERO) {
    return null;
  }

  const divisor = greatestCommonDivisor(numerator, denominator);

  return {
    numerator: numerator / divisor,
    denominator: denominator / divisor,
  };
}

/** Read rounded thirds and sixths, such as 0.333 or a saved 333/1000, as the fraction they stand for. */
function restoreRoundedFraction(value: Rational): Rational {
  const whole = value.numerator / value.denominator;
  const part = Number(value.numerator % value.denominator) / Number(value.denominator);
  // Recipes round these amounts to two or more decimals, which leaves a power of ten below the line.
  if (value.denominator < BigInt(50) || BigInt(10) ** BigInt(12) % value.denominator !== ZERO) {
    return value;
  }
  const match = [[1, 3], [2, 3], [1, 6], [5, 6]].find(([top, bottom]) => Math.abs(part - top / bottom) < 0.0034) ??
    (value.denominator === BigInt(50) && part === 0.66 ? [2, 3] : undefined);
  return match ? rational(whole * BigInt(match[1]) + BigInt(match[0]), BigInt(match[1]))! : value;
}

export function parseQuantity(value: string | null): Rational | null {
  const exact = parseExactQuantity(value);
  return exact && restoreRoundedFraction(exact);
}

function parseExactQuantity(value: string | null): Rational | null {
  if (value === null) {
    return null;
  }

  const quantity = value.trim();
  let match = /^(\d+)$/.exec(quantity);

  if (match) {
    return rational(BigInt(match[1]), ONE);
  }

  match = /^(\d+)\.(\d+)$/.exec(quantity);

  if (match) {
    const scale = BigInt(10) ** BigInt(match[2].length);
    return rational(BigInt(match[1]) * scale + BigInt(match[2]), scale);
  }

  match = /^(\d+)\/(\d+)$/.exec(quantity);

  if (match) {
    return rational(BigInt(match[1]), BigInt(match[2]));
  }

  match = /^(\d+)\s+(\d+)\/(\d+)$/.exec(quantity);

  if (match) {
    const denominator = BigInt(match[3]);

    if (denominator === ZERO) {
      return null;
    }

    return rational(
      BigInt(match[1]) * denominator + BigInt(match[2]),
      denominator,
    );
  }

  return null;
}

function parseRecipeQuantity(value: string | null): Rational | null {
  const single = parseQuantity(value);
  if (single || value === null) {
    return single;
  }

  const range = value.trim().split(/\s*[-–]\s*/u);
  if (range.length !== 2) {
    return null;
  }
  const minimum = parseQuantity(range[0]);
  const maximum = parseQuantity(range[1]);
  return minimum && maximum && compare(minimum, maximum) <= 0 ? maximum : null;
}

export function add(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.denominator + right.numerator * left.denominator,
    left.denominator * right.denominator,
  )!;
}

export function subtract(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.denominator - right.numerator * left.denominator,
    left.denominator * right.denominator,
  )!;
}

export function multiplyRational(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.numerator,
    left.denominator * right.denominator,
  )!;
}

export function divide(left: Rational, right: Rational): Rational {
  return rational(
    left.numerator * right.denominator,
    left.denominator * right.numerator,
  )!;
}

export function normalizeUnit(unit: string | null): string {
  const normalized = normalizeGroceryText(unit ?? "").replace(/\.$/u, "");
  return wholeItemUnits.has(normalized) ? "" : packageUnits.get(normalized) ?? countUnits.get(normalized) ?? normalized;
}

/** The unit of an ingredient, which may be part of its name, as in "4 garlic cloves". */
function writtenUnit(ingredient: GroceryIngredient | StockIngredient): string {
  const unit = ingredient.unit?.trim().replace(/\s+/gu, " ").replace(/\.$/u, "") ?? "";
  if (normalizeUnit(unit)) {
    return unit;
  }
  return identifyIngredient(ingredient.name).unitInName ?? "";
}

export function ingredientName(
  ingredient: GroceryIngredient | StockIngredient,
): { normalizedName: string; displayName: string } {
  return identifyIngredient(ingredient.normalizedName || ingredient.name, ingredient.unit);
}

/**
 * What one of a unit measures for this ingredient. Known products compare across kinds of units,
 * so cups of flour come out of a bag in pounds, and garlic cloves out of a head.
 */
function unitMeasure(normalizedName: string, unit: string): { dimension: string; factor: Rational } | null {
  const product = storeProduct(normalizedName);
  const measurement = measurementUnits.get(unit);
  if (product) {
    const known = product.units[unit] ?? product.units[unit.replace(/s$/u, "")];
    if (known) {
      return { dimension: product.base, factor: parseExactQuantity(known)! };
    }
    const reference = measurement?.dimension === "ml"
      ? { size: product.units.cup, measure: CUP_MILLILITERS }
      : { size: product.units.lb, measure: POUND_GRAMS };
    if (measurement && measurement.dimension !== product.base && reference.size) {
      const share = divide(parseExactQuantity(measurement.factor)!, parseExactQuantity(reference.measure)!);
      return { dimension: product.base, factor: multiplyRational(share, parseExactQuantity(reference.size)!) };
    }
  }
  if (unit === "stick" && /\bbutter$/u.test(normalizedName)) {
    return { dimension: "ml", factor: parseExactQuantity(BUTTER_STICK)! };
  }
  if (wholeCountUnits.has(unit)) {
    return { dimension: "", factor: { numerator: ONE, denominator: ONE } };
  }
  return measurement ? { dimension: measurement.dimension, factor: parseExactQuantity(measurement.factor)! } : null;
}

export function ingredientAmount(
  ingredient: GroceryIngredient | StockIngredient,
  recipeAmount = false,
): IngredientAmount | null {
  const count = recipeAmount
    ? parseRecipeQuantity(ingredient.quantity)
    : parseQuantity(ingredient.quantity);
  if (!count) {
    return null;
  }

  const displayUnit = writtenUnit(ingredient);
  const unit = normalizeUnit(displayUnit);
  const { normalizedName } = ingredientName(ingredient);
  const measurement = unitMeasure(normalizedName, unit);
  if (measurement) {
    const { factor } = measurement;
    return {
      quantity: multiplyRational(count, factor),
      normalizedUnit: measurement.dimension,
      displayUnit,
      displayFactor: factor,
    };
  }

  const packageUnit = packageUnits.get(unit);
  const packageSize = parseQuantity(ingredient.packageQuantity ?? null);
  const packageMeasurement = packageSize
    ? unitMeasure(normalizedName, normalizeUnit(ingredient.packageUnit ?? null))
    : null;

  if (packageUnit && packageSize && packageMeasurement) {
    const { factor } = packageMeasurement;
    const size = multiplyRational(packageSize, factor);
    return {
      quantity: multiplyRational(count, size),
      normalizedUnit: packageMeasurement.dimension,
      displayUnit: ingredient.packageUnit?.trim() ?? "",
      displayFactor: factor,
      package: {
        count,
        unit: packageUnit,
        size,
        dimension: packageMeasurement.dimension,
      },
    };
  }

  return {
    quantity: count,
    normalizedUnit: unit,
    displayUnit,
    displayFactor: { numerator: ONE, denominator: ONE },
  };
}

export function compare(left: Rational, right: Rational): number {
  const difference =
    left.numerator * right.denominator - right.numerator * left.denominator;

  if (difference < ZERO) {
    return -1;
  }

  if (difference > ZERO) {
    return 1;
  }

  return 0;
}

/** Kitchen amounts read best as fractions, such as 1 1/2. Others read best as decimals, such as 1.85 instead of 1 17/20. */
function readsAsDecimal(denominator: bigint): boolean {
  const isExactDecimal = BigInt(1000) % denominator === ZERO;
  return isExactDecimal ? BigInt(8) % denominator !== ZERO : denominator > BigInt(100);
}

export function formatExactQuantity(value: Rational): string {
  if (readsAsDecimal(value.denominator)) {
    const decimal = Number((Number(value.numerator) / Number(value.denominator)).toFixed(3));
    if (decimal !== 0) {
      return String(decimal);
    }
  }
  const whole = value.numerator / value.denominator;
  const remainder = value.numerator % value.denominator;

  if (remainder === ZERO) {
    return whole.toString();
  }

  if (whole === ZERO) {
    return `${remainder}/${value.denominator}`;
  }

  return `${whole} ${remainder}/${value.denominator}`;
}

export function formatQuantity(value: Rational): string {
  if (value.denominator > BigInt(100)) {
    const scaled = value.numerator * BigInt(16);
    const rounded = (scaled + value.denominator - ONE) / value.denominator;
    return formatExactQuantity(rational(rounded, BigInt(16))!);
  }
  return formatExactQuantity(value);
}

function isWeight(unit: string | null | undefined): boolean {
  return measurementUnits.get(normalizeUnit(unit ?? ""))?.dimension === "g";
}

/** With a weight's unit, a weighed amount stays as it was, so 1.67 lb is not taken for a rounded 1 2/3. */
export function formatIngredientQuantity(value: string | null, unit?: string | null): string | null {
  const amount = isWeight(unit) ? parseExactQuantity(value) : parseQuantity(value);
  return amount ? formatExactQuantity(amount) : value;
}

/** Add a purchased amount to a pantry amount, returning the target pantry unit. */
export function combineCompatibleIngredientQuantities(
  currentQuantity: string | null,
  currentUnit: string | null,
  purchasedQuantity: string,
  purchasedUnit: string,
): string | null {
  const current = ingredientAmount({ name: "", quantity: currentQuantity, unit: currentUnit });
  const purchased = ingredientAmount({ name: "", quantity: purchasedQuantity, unit: purchasedUnit });
  if (!current || !purchased || current.quantity.numerator <= ZERO ||
    purchased.quantity.numerator <= ZERO || current.normalizedUnit !== purchased.normalizedUnit) {
    return null;
  }
  if (isWeight(currentUnit) && normalizeUnit(currentUnit) === normalizeUnit(purchasedUnit)) {
    return formatExactQuantity(add(parseExactQuantity(currentQuantity)!, parseExactQuantity(purchasedQuantity)!));
  }
  return formatExactQuantity(divide(add(current.quantity, purchased.quantity), current.displayFactor));
}

export function isPositiveIngredientQuantity(value: string): boolean {
  const quantity = parseQuantity(value);
  return quantity !== null && quantity.numerator > ZERO;
}

export function coveredQuantity(needed: string, remaining: string): string | null {
  const neededAmount = parseQuantity(needed);
  const remainingAmount = parseQuantity(remaining);
  if (!neededAmount || !remainingAmount || compare(neededAmount, remainingAmount) < 0) {
    return null;
  }
  return formatQuantity(subtract(neededAmount, remainingAmount));
}

function normalizedKey(name: string, unit: string): string {
  return JSON.stringify([name, unit]);
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function preferredDisplayText(left: string, right: string): string {
  const leftIsAllUppercase = left.length > 1 && left === left.toUpperCase();
  const rightIsAllUppercase = right.length > 1 && right === right.toUpperCase();

  if (leftIsAllUppercase !== rightIsAllUppercase) {
    return leftIsAllUppercase ? right : left;
  }

  return compareText(left, right) <= 0 ? left : right;
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort(compareText);
}

function stripSortFields(line: SortableGroceryLine): GroceryLineCalculation {
  return {
    id: line.id,
    name: line.name,
    quantity: line.quantity,
    unit: line.unit,
    recipeIds: line.recipeIds,
    ...(line.pantryItemId ? { pantryItemId: line.pantryItemId } : {}),
    calculation: line.calculation,
    ...(line.warning ? { warning: line.warning } : {}),
    ...(line.coverage ? { coverage: line.coverage } : {}),
    ...(line.pantryCheck ? { pantryCheck: line.pantryCheck } : {}),
  };
}

type PantryStock = {
  quantities: Map<string, Rational>;
  packageCounts: Map<string, Rational>;
  unknownPackageCounts: Map<string, Rational>;
};

function addStock(
  stock: Map<string, Rational>,
  key: string,
  quantity: Rational,
) {
  const existing = stock.get(key);
  stock.set(key, existing ? add(existing, quantity) : quantity);
}

function buildPantryStock(pantryItems: PantryItemForGroceryList[]) {
  const pantryStock: PantryStock = {
    quantities: new Map(),
    packageCounts: new Map(),
    unknownPackageCounts: new Map(),
  };

  for (const pantryItem of pantryItems) {
    const amount = ingredientAmount(pantryItem);
    if (!amount) {
      continue;
    }

    const name = ingredientName(pantryItem).normalizedName;
    const quantityKey = normalizedKey(name, amount.normalizedUnit);
    addStock(pantryStock.quantities, quantityKey, amount.quantity);

    const packageUnit = packageUnits.get(normalizeUnit(pantryItem.unit));
    if (packageUnit) {
      const packageKey = normalizedKey(name, packageUnit);
      const count = amount.package?.count ?? amount.quantity;
      addStock(pantryStock.packageCounts, packageKey, count);
      if (!amount.package) {
        addStock(pantryStock.unknownPackageCounts, packageKey, count);
      }
    }
  }

  return pantryStock;
}

/** Pantry stock prepared once, so comparing many recipes does not re-read every item. */
export type PantryIndex = {
  stock: PantryStock;
  itemsByName: Map<string, PantryItemForGroceryList[]>;
  /** Normalized names of what the person always has at home. */
  staples: ReadonlySet<string>;
};

const NO_STAPLES: ReadonlySet<string> = new Set();

export function indexPantry(pantryItems: PantryItemForGroceryList[], staples = NO_STAPLES): PantryIndex {
  return { stock: buildPantryStock(pantryItems), itemsByName: groupPantryByName(pantryItems), staples };
}

/** Whether an ingredient is a staple. "Salt and pepper" on one recipe line needs both to be. */
export function isStapleName(normalizedName: string, staples: ReadonlySet<string>): boolean {
  if (staples.size === 0 || staples.has(normalizedName)) {
    return staples.has(normalizedName);
  }
  const parts = normalizedName.split(/\s+(?:and|&)\s+/u);
  return parts.length > 1 && parts.every((part) => staples.has(identifyIngredient(part).normalizedName));
}

function groupPantryByName(pantryItems: PantryItemForGroceryList[]) {
  const pantryByName = new Map<string, PantryItemForGroceryList[]>();

  for (const pantryItem of pantryItems) {
    const name = ingredientName(pantryItem).normalizedName;
    const matching = pantryByName.get(name) ?? [];
    matching.push(pantryItem);
    pantryByName.set(name, matching);
  }

  return pantryByName;
}

/** Whether there is any of an ingredient, for recipes that leave the amount to the cook. An item without an amount counts. */
function hasAnyStock(items: PantryItemForGroceryList[] | undefined): boolean {
  return items?.some((item) => {
    const amount = ingredientAmount(item);
    return !amount || compare(amount.quantity, { numerator: ZERO, denominator: ONE }) > 0;
  }) ?? false;
}

/** Whether stock exists but cannot be subtracted from a requirement in this unit. */
function isUncomparableStock(
  item: PantryItemForGroceryList,
  requiredUnit: string,
  hasPhysicalDemand: boolean,
): boolean {
  const stockAmount = ingredientAmount(item);
  if (!stockAmount) {
    return true;
  }
  if (stockAmount.normalizedUnit === requiredUnit) {
    return false;
  }
  return !(
    !hasPhysicalDemand &&
    packageUnits.has(requiredUnit) &&
    packageUnits.get(normalizeUnit(item.unit)) === requiredUnit
  );
}

function describePantryStock(items: PantryItemForGroceryList[]): string | undefined {
  const amounts = items.flatMap((item) => {
    const quantity = item.quantity?.trim();
    if (!quantity) {
      return ["some"];
    }
    const amount = ingredientAmount(item);
    if (amount && amount.quantity.numerator <= ZERO) {
      return [];
    }
    return [[formatIngredientQuantity(quantity), item.unit?.trim()].filter(Boolean).join(" ")];
  });

  return amounts.length > 0 ? [...new Set(amounts)].join(" + ") : undefined;
}

type RecipeRequirement = {
  displayName: string;
  quantities: Map<string, Rational>;
  tentativePackages: NonNullable<IngredientAmount["package"]>[];
  unresolved: boolean;
  /** Some of the need is "to taste" or has no amount, so any stock covers it. A measured amount of the same ingredient decides for it. */
  isLoose?: boolean;
};

function recipeRequirementsByName(recipe: RecipeForGroceryList) {
  const requirements = new Map<string, RecipeRequirement>();

  for (const ingredient of recipe.ingredients) {
    const { normalizedName, displayName } = ingredientName(ingredient);
    if (ordinaryRecipeWater.test(normalizedName)) {
      continue;
    }
    const amount = ingredientAmount(ingredient, true);
    const current = requirements.get(normalizedName) ?? {
      displayName,
      quantities: new Map<string, Rational>(),
      tentativePackages: [],
      unresolved: false,
    };

    current.displayName = preferredDisplayText(
      current.displayName,
      displayName,
    );

    if (!amount) {
      if (looseAmount.test(ingredient.quantity?.trim() ?? "")) {
        current.isLoose = true;
      } else {
        current.unresolved = true;
      }
    } else {
      const existing = current.quantities.get(amount.normalizedUnit);
      current.quantities.set(
        amount.normalizedUnit,
        existing ? add(existing, amount.quantity) : amount.quantity,
      );
      if (amount.package) {
        current.tentativePackages.push(amount.package);
      }
    }

    requirements.set(normalizedName, current);
  }

  return requirements;
}

function stockForRequirement(
  stock: PantryStock,
  name: string,
  unit: string,
  hasPhysicalDemand: boolean,
): Rational | undefined {
  const key = normalizedKey(name, unit);
  if (!hasPhysicalDemand && packageUnits.has(unit)) {
    return stock.packageCounts.get(key);
  }
  if (hasPhysicalDemand && packageUnits.has(unit)) {
    // Known packages may already have been counted toward the physical demand.
    return stock.unknownPackageCounts.get(key);
  }
  return stock.quantities.get(key);
}

/** What the pantry covers, then what staples do. Stock comes first, so only the rest is an assumption. */
function requirementCoverage(
  name: string,
  requirement: RecipeRequirement,
  pantry: PantryIndex,
): "exact" | "assumed" | "tentative" | "missing" {
  const coverage = stockCoverage(name, requirement, pantry);
  return coverage !== "exact" && isStapleName(name, pantry.staples) ? "assumed" : coverage;
}

function stockCoverage(
  name: string,
  requirement: RecipeRequirement,
  { stock, itemsByName }: Pick<PantryIndex, "stock" | "itemsByName">,
): "exact" | "tentative" | "missing" {
  if (requirement.unresolved) {
    return "missing";
  }
  if (requirement.isLoose && requirement.quantities.size === 0) {
    return hasAnyStock(itemsByName.get(name)) ? "exact" : "missing";
  }

  const hasPhysicalDemand = [...requirement.quantities.keys()].some(
    (unit) => unit === "g" || unit === "ml",
  );
  const deficits = [...requirement.quantities].flatMap(([unit, quantity]) => {
    const available = stockForRequirement(stock, name, unit, hasPhysicalDemand);
    const missing = subtract(quantity, available ?? { numerator: ZERO, denominator: ONE });
    return compare(missing, { numerator: ZERO, denominator: ONE }) > 0
      ? [{ unit, missing }]
      : [];
  });

  if (deficits.length === 0) {
    return "exact";
  }

  // Unknown package sizes only help when the recipe itself specifies a package.
  // Do not infer a size for an arbitrary mass or volume requirement.
  if (
    deficits.length !== 1 ||
    requirement.tentativePackages.length === 0 ||
    requirement.quantities.size !== 1
  ) {
    return "missing";
  }

  const [{ unit, missing }] = deficits;
  if (unit !== "g" && unit !== "ml") {
    return "missing";
  }

  const candidates = requirement.tentativePackages.filter(
    (candidate) => candidate.dimension === unit,
  );
  const reference = candidates[0];
  if (
    !reference ||
    candidates.length !== requirement.tentativePackages.length ||
    candidates.some(
      (candidate) =>
        candidate.unit !== reference.unit ||
        compare(candidate.size, reference.size) !== 0,
    )
  ) {
    return "missing";
  }

  const packageMass = candidates.reduce(
    (total, candidate) => add(total, multiplyRational(candidate.count, candidate.size)),
    { numerator: ZERO, denominator: ONE },
  );
  const requiredAmount = requirement.quantities.get(unit);
  if (!requiredAmount || compare(packageMass, requiredAmount) !== 0) {
    return "missing";
  }

  const available = stock.unknownPackageCounts.get(
    normalizedKey(name, reference.unit),
  );
  const needed = divide(missing, reference.size);
  return available !== undefined && compare(available, needed) >= 0
    ? "tentative"
    : "missing";
}

export function calculateRecipeAvailability(
  recipe: RecipeForGroceryList,
  pantry: PantryIndex,
): RecipeAvailability {
  const requirements = recipeRequirementsByName(recipe);
  const availableNames: string[] = [];
  const tentativeNames: string[] = [];
  const assumedNames: string[] = [];

  for (const [normalizedName, requirement] of requirements) {
    const coverage = requirementCoverage(
      normalizedName,
      requirement,
      pantry,
    );

    if (coverage !== "missing") {
      availableNames.push(requirement.displayName);
      if (coverage === "tentative") {
        tentativeNames.push(requirement.displayName);
      } else if (coverage === "assumed") {
        assumedNames.push(requirement.displayName);
      }
    }
  }

  return {
    available: availableNames.length,
    total: requirements.size,
    availableNames: availableNames.sort((left, right) =>
      compareText(
        identifyIngredient(left).normalizedName,
        identifyIngredient(right).normalizedName,
      ),
    ),
    ...(tentativeNames.length > 0
      ? { tentativeNames: tentativeNames.sort(compareText) }
      : {}),
    ...(assumedNames.length > 0 ? { assumedNames: assumedNames.sort(compareText) } : {}),
  };
}

/** Allocate comparable pantry stock to ingredient rows in recipe order. */
export function calculateIngredientAvailability(
  recipe: RecipeForGroceryList,
  { stock, itemsByName: pantryByName, staples }: PantryIndex,
): IngredientAvailability[] {
  const remainingStock = new Map<string, Rational>();
  const physicalDemandNames = new Set<string>();

  for (const ingredient of recipe.ingredients) {
    const amount = ingredientAmount(ingredient, true);
    if (amount?.normalizedUnit === "g" || amount?.normalizedUnit === "ml") {
      physicalDemandNames.add(ingredientName(ingredient).normalizedName);
    }
  }

  const rows = recipe.ingredients.map((ingredient, index): IngredientAvailability => {
    const { normalizedName, displayName } = ingredientName(ingredient);
    const amount = ingredientAmount(ingredient, true);
    const base = {
      index,
      name: displayName,
      quantity: ingredient.quantity,
      unit: ingredient.unit,
    };
    if (ordinaryRecipeWater.test(normalizedName)) {
      return { ...base, status: "full" as const, availableQuantity: null, remainingQuantity: null };
    }
    if (!amount) {
      const isLoose = looseAmount.test(ingredient.quantity?.trim() ?? "");
      return {
        ...base,
        status: !isLoose ? "unknown" as const : hasAnyStock(pantryByName.get(normalizedName)) ? "full" as const : "missing" as const,
        availableQuantity: null,
        remainingQuantity: null,
      };
    }

    const hasPhysicalDemand = physicalDemandNames.has(normalizedName);
    const key = normalizedKey(normalizedName, amount.normalizedUnit);
    const available = remainingStock.get(key) ?? stockForRequirement(
      stock,
      normalizedName,
      amount.normalizedUnit,
      hasPhysicalDemand,
    ) ?? { numerator: ZERO, denominator: ONE };
    const covered = compare(available, amount.quantity) < 0 ? available : amount.quantity;
    remainingStock.set(key, subtract(available, covered));

    const uncomparableStock = (pantryByName.get(normalizedName) ?? []).some((item) =>
      isUncomparableStock(item, amount.normalizedUnit, hasPhysicalDemand));
    const needed = subtract(amount.quantity, covered);
    const status = compare(needed, { numerator: ZERO, denominator: ONE }) <= 0
      ? "full"
      : uncomparableStock
        ? "unknown"
        : compare(covered, { numerator: ZERO, denominator: ONE }) > 0
          ? "partial"
          : "missing";

    return {
      ...base,
      status,
      availableQuantity: formatQuantity(divide(available, amount.displayFactor)),
      remainingQuantity: formatQuantity(divide(needed, amount.displayFactor)),
    };
  });

  return rows.map((row, index) =>
    row.status !== "full" && isStapleName(ingredientName(recipe.ingredients[index]).normalizedName, staples)
      ? { ...row, status: "full", availableQuantity: null, remainingQuantity: null, isAssumed: true }
      : row);
}

const MAX_SUMMARY_NEEDS = 2;

/** What a recipe list shows about pantry stock. */
export function summarizeRecipeAvailability(
  recipe: RecipeForGroceryList,
  pantry: PantryIndex,
): RecipeAvailabilitySummary {
  const { available, total, tentativeNames, assumedNames } = calculateRecipeAvailability(recipe, pantry);
  const rows = calculateIngredientAvailability(recipe, pantry);
  const needs = rows.filter((row) => row.status !== "full");
  const unknownCount = needs.filter((row) => row.status === "unknown").length;
  return {
    available,
    total,
    tentative: tentativeNames?.length ?? 0,
    ...(assumedNames ? { assumed: assumedNames.length } : {}),
    isReady: rows.length > 0 && needs.length === 0,
    neededCount: needs.length - unknownCount,
    unknownCount,
    needs: needs.slice(0, MAX_SUMMARY_NEEDS),
  };
}

/** Pantry stock for each normalized name, with comparable amounts added together. */
export function describePantryAmounts({ itemsByName }: PantryIndex): Map<string, string[]> {
  return new Map([...itemsByName].map(([name, items]) => {
    const amounts: Array<{ quantity: string | null; unit: string | null }> = [];
    for (const { quantity, unit } of items) {
      const match = quantity
        ? amounts.find((amount) => combineCompatibleIngredientQuantities(amount.quantity, amount.unit, quantity, unit ?? "") !== null)
        : undefined;
      if (match && quantity) {
        match.quantity = combineCompatibleIngredientQuantities(match.quantity, match.unit, quantity, unit ?? "");
      } else {
        amounts.push({ quantity, unit });
      }
    }
    return [name, amounts.map(({ quantity, unit }) =>
      quantity ? [quantity, unit].filter(Boolean).join(" ") : "quantity not set")];
  }));
}

export function calculateRecipeRecommendations<TRecipe extends RecipeForGroceryList>(
  recipes: TRecipe[],
  pantry: PantryIndex,
  visibleGroceryLines: Pick<GroceryLineCalculation, "name" | "unit">[],
  selectedRecipeIds: ReadonlySet<string>,
): RecipeRecommendation<TRecipe>[] {
  const groceryNames = new Set(
    visibleGroceryLines.map(
      (line) =>
        identifyIngredient(line.name, line.unit).normalizedName,
    ),
  );

  return recipes
    .filter((recipe) => !selectedRecipeIds.has(recipe.id))
    .map((recipe) => {
      const requirements = recipeRequirementsByName(recipe);
      const pantryCoveredNames: string[] = [];
      const tentativePantryNames: string[] = [];
      const assumedNames: string[] = [];
      const groceryOverlapNames: string[] = [];
      const missingNames: string[] = [];

      for (const [normalizedName, requirement] of requirements) {
        const coverage = requirementCoverage(
          normalizedName,
          requirement,
          pantry,
        );
        if (coverage !== "missing") {
          pantryCoveredNames.push(requirement.displayName);
          if (coverage === "tentative") {
            tentativePantryNames.push(requirement.displayName);
          } else if (coverage === "assumed") {
            assumedNames.push(requirement.displayName);
          }
        } else if (groceryNames.has(normalizedName)) {
          groceryOverlapNames.push(requirement.displayName);
        } else {
          missingNames.push(requirement.displayName);
        }
      }

      const sortNames = (names: string[]) =>
        names.sort((left, right) =>
          compareText(
            identifyIngredient(left).normalizedName,
            identifyIngredient(right).normalizedName,
          ),
        );

      return {
        recipe,
        pantryCoveredNames: sortNames(pantryCoveredNames),
        ...(tentativePantryNames.length > 0
          ? { tentativePantryNames: sortNames(tentativePantryNames) }
          : {}),
        ...(assumedNames.length > 0 ? { assumedNames: sortNames(assumedNames) } : {}),
        groceryOverlapNames: sortNames(groceryOverlapNames),
        missingNames: sortNames(missingNames),
        total: requirements.size,
      };
    })
    // Staples alone do not make a match, or everything with salt in it would be suggested.
    .filter(
      (recommendation) =>
        recommendation.pantryCoveredNames.length +
          recommendation.groceryOverlapNames.length >
          (recommendation.assumedNames?.length ?? 0) ||
        (recommendation.total > 0 && recommendation.missingNames.length === 0),
    )
    .sort((left, right) => {
      const leftCovered =
        left.pantryCoveredNames.length + left.groceryOverlapNames.length;
      const rightCovered =
        right.pantryCoveredNames.length + right.groceryOverlapNames.length;

      return (
        left.missingNames.length - right.missingNames.length ||
        rightCovered * left.total - leftCovered * right.total ||
        right.groceryOverlapNames.length - left.groceryOverlapNames.length ||
        right.pantryCoveredNames.length - left.pantryCoveredNames.length ||
        compareText(
          left.recipe.name.toLowerCase(),
          right.recipe.name.toLowerCase(),
        ) ||
        compareText(left.recipe.id, right.recipe.id)
      );
    });
}

function recipeMultiplier(requested: number | RationalMultiplier): Rational {
  const whole = { numerator: ONE, denominator: ONE };
  if (typeof requested === "number") {
    return Number.isSafeInteger(requested) && requested > 0 ? { numerator: BigInt(requested), denominator: ONE } : whole;
  }
  return requested.denominator > ZERO && requested.numerator > ZERO
    ? rational(requested.numerator, requested.denominator)!
    : whole;
}

function unclearAmountWarning(multiplier: Rational): string {
  if (compare(multiplier, { numerator: ONE, denominator: ONE }) === 0) {
    return unresolvedQuantityWarning;
  }
  return multiplier.denominator === ONE
    ? `${formatQuantity(multiplier)} preparations require manual quantity verification.`
    : "Scaled serving amount requires manual quantity verification.";
}

/** Add up what every recipe needs, keeping amounts apart only where their units cannot be compared. */
function collectDemand(
  recipes: RecipeForGroceryList[],
  recipeMultipliers?: ReadonlyMap<string, number | RationalMultiplier>,
): Map<string, IngredientDemand> {
  const demandByName = new Map<string, IngredientDemand>();

  for (const recipe of recipes) {
    const multiplier = recipeMultiplier(recipeMultipliers?.get(recipe.id) ?? 1);

    for (const ingredient of recipe.ingredients) {
      const { normalizedName, displayName } = ingredientName(ingredient);
      if (ordinaryRecipeWater.test(normalizedName)) {
        continue;
      }
      const demand: IngredientDemand = demandByName.get(normalizedName) ?? {
        name: displayName,
        normalizedName,
        recipeIds: new Set(),
        requirements: new Map(),
        unclearAmounts: new Map(),
        looseAmounts: new Set(),
      };
      demandByName.set(normalizedName, demand);
      demand.name = preferredDisplayText(demand.name, displayName);
      demand.recipeIds.add(recipe.id);

      const amount = ingredientAmount(ingredient, true);
      if (!amount) {
        const text = ingredient.quantity?.trim() ?? "";
        if (looseAmount.test(text)) {
          demand.looseAmounts.add(text);
        } else {
          const unclear = { quantity: text, unit: writtenUnit(ingredient) };
          demand.unclearAmounts.set(amountText(unclear), unclear);
          demand.unclearWarning = unclearAmountWarning(multiplier);
        }
        continue;
      }

      const requirement: ComputedRequirement = demand.requirements.get(amount.normalizedUnit) ?? {
        normalizedName,
        normalizedUnit: amount.normalizedUnit,
        quantity: { numerator: ZERO, denominator: ONE },
        writtenUnits: [],
        tentativePackages: [],
      };
      demand.requirements.set(amount.normalizedUnit, requirement);
      requirement.quantity = add(requirement.quantity, multiplyRational(amount.quantity, multiplier));
      requirement.writtenUnits.push({ label: amount.displayUnit, factor: amount.displayFactor });
      if (amount.package) {
        requirement.tentativePackages.push({
          ...amount.package,
          count: multiplyRational(amount.package.count, multiplier),
        });
      }
    }
  }

  return demandByName;
}

function amountText({ quantity, unit }: { quantity: string; unit: string }): string {
  return [quantity, unit].filter(Boolean).join(" ");
}

/** The longest amount a saved list accepts. */
const MAX_AMOUNT_LENGTH = 100;

function joinAmounts(texts: string[]): string {
  const joined = texts.join(" + ");
  if (joined.length <= MAX_AMOUNT_LENGTH) {
    return joined;
  }
  const more = " + more";
  let kept = texts;
  while (kept.length > 1 && kept.join(" + ").length + more.length > MAX_AMOUNT_LENGTH) {
    kept = kept.slice(0, -1);
  }
  return `${kept.join(" + ").slice(0, MAX_AMOUNT_LENGTH - more.length)}${more}`;
}

const isEasyFraction = (value: Rational) => value.denominator <= BigInt(4);

/** The unit to write a total in. It depends on the whole need, so covering part of it keeps the unit. */
function totalUnit({ normalizedUnit, quantity, writtenUnits }: ComputedRequirement): WrittenUnit {
  const bySize = writtenUnits.toSorted((left, right) =>
    compare(left.factor, right.factor) || compareText(left.label, right.label));
  const smallest = bySize[0];
  const countUnit = countUnits.get(normalizedUnit);
  if (countUnit && new Set(writtenUnits.map(({ label }) => label)).size > 1) {
    const isOne = compare(quantity, { numerator: ONE, denominator: ONE }) <= 0;
    return { ...smallest, label: unitFor(countUnit, !isOne) };
  }
  const labels = new Set(writtenUnits.map(({ label }) => normalizeUnit(label)));
  const measure = kitchenMeasures.get(normalizeUnit(smallest.label));
  if (writtenUnits.length === 1 || !measure || (labels.size === 1 && labels.has("stick")) ||
    ![...labels].every((label) => kitchenMeasures.has(label))) {
    return smallest;
  }

  // A cup can stand for a weight, such as 120 g of flour, so work from the unit that was written.
  const [cup, tablespoon, teaspoon] = ["cup", "tbsp", "tsp"].map((unit) => multiplyRational(
    smallest.factor, divide(parseExactQuantity(kitchenMeasures.get(unit)!)!, parseExactQuantity(measure)!)));
  const amountIn = (factor: Rational) => divide(quantity, factor);
  const quarter = { numerator: ONE, denominator: BigInt(4) };
  const whole = { numerator: ONE, denominator: ONE };
  const cups = amountIn(cup);
  const isCups = isEasyFraction(cups) ? compare(cups, quarter) >= 0 : compare(cups, whole) >= 0 && cups.denominator <= BigInt(8);
  const best = isCups ? cup
    : isEasyFraction(amountIn(tablespoon)) && compare(amountIn(tablespoon), whole) >= 0 ? tablespoon
      : isEasyFraction(amountIn(teaspoon)) ? teaspoon
        : smallest.factor;
  const label = bySize.find(({ factor }) => compare(factor, best) === 0)?.label ??
    (best === cup ? "cup" : best === tablespoon ? "Tbsp" : "tsp");
  return { label, factor: best };
}

/** Weights and volumes read best after counts, as in "1/2 bunch + 5 Tbsp". */
function comparePartOrder(left: AmountPart, right: AmountPart): number {
  const rank = ({ normalizedUnit }: AmountPart) =>
    normalizedUnit === "ml" ? 3 : normalizedUnit === "g" ? 2 : normalizedUnit === "" ? 1 : 0;
  return rank(left) - rank(right) || compareText(left.normalizedUnit, right.normalizedUnit);
}

export function calculateGroceryLines(
  recipes: RecipeForGroceryList[],
  pantryItems: PantryItemForGroceryList[],
  selectedPantryItemIds: ReadonlySet<string>,
  recipeMultipliers?: ReadonlyMap<string, number | RationalMultiplier>,
): GroceryLineCalculation[] {
  const pantryStock = buildPantryStock(pantryItems);
  const pantryByName = groupPantryByName(pantryItems);
  const lines: SortableGroceryLine[] = [];
  const mergedPantryItemIds = new Set<string>();

  for (const demand of collectDemand(recipes, recipeMultipliers).values()) {
    const { normalizedName } = demand;
    const stockItems = pantryByName.get(normalizedName) ?? [];
    const hasPhysicalDemand = demand.requirements.has("g") || demand.requirements.has("ml");
    const parts: AmountPart[] = [];
    let isTentative = false;

    for (const requirement of demand.requirements.values()) {
      const { normalizedUnit, quantity, tentativePackages } = requirement;
      const coverage = stockCoverage(normalizedName, {
        displayName: demand.name,
        quantities: new Map([[normalizedUnit, quantity]]),
        tentativePackages,
        unresolved: false,
      }, { stock: pantryStock, itemsByName: pantryByName });

      if (coverage === "tentative") {
        const [referencePackage] = tentativePackages;
        const known = pantryStock.quantities.get(normalizedKey(normalizedName, normalizedUnit)) ??
          { numerator: ZERO, denominator: ONE };
        isTentative = true;
        parts.push({
          quantity: formatQuantity(divide(subtract(quantity, known), referencePackage.size)),
          unit: referencePackage.unit,
          normalizedUnit: referencePackage.unit,
        });
        continue;
      }

      const available = stockForRequirement(pantryStock, normalizedName, normalizedUnit, hasPhysicalDemand) ??
        { numerator: ZERO, denominator: ONE };
      const shortage = subtract(quantity, available);
      if (compare(shortage, { numerator: ZERO, denominator: ONE }) > 0) {
        const { label, factor } = totalUnit(requirement);
        parts.push({ quantity: formatQuantity(divide(shortage, factor)), unit: label, normalizedUnit });
      }
    }

    const unclearAmounts = [...demand.unclearAmounts.values()].sort((left, right) =>
      compareText(amountText(left), amountText(right)));
    if (parts.length === 0 && unclearAmounts.length === 0 && demand.requirements.size > 0) {
      // The pantry covers every measured amount, which leaves enough for "to taste" as well.
      continue;
    }

    parts.sort(comparePartOrder);
    const amounts = [...parts, ...unclearAmounts];
    const looseText = [...demand.looseAmounts].sort(compareText).at(-1) ?? "";
    const pantryCheck = describePantryStock(stockItems.filter((item) =>
      parts.every(({ normalizedUnit }) => isUncomparableStock(item, normalizedUnit, hasPhysicalDemand))));
    const selectedItems = stockItems.filter((item) => selectedPantryItemIds.has(item.id))
      .sort((left, right) => compareText(left.id, right.id));
    selectedItems.forEach((item) => mergedPantryItemIds.add(item.id));
    const warning = isTentative ? unverifiedPackageWarning : demand.unclearWarning;

    lines.push({
      // One line per ingredient, so its name is an ID that survives a change in amounts.
      id: `recipe:${JSON.stringify([normalizedName])}`,
      name: demand.name,
      quantity: amounts.length === 1 ? amounts[0].quantity : joinAmounts(amounts.map(amountText)) || looseText,
      unit: amounts.length === 1 ? amounts[0].unit : "",
      recipeIds: sortedUnique(demand.recipeIds),
      ...(selectedItems.length ? { pantryItemId: selectedItems[0].id } : {}),
      ...(pantryCheck && !isTentative ? { pantryCheck } : {}),
      calculation: isTentative || parts.length === 0 ? "unresolved" : "computed",
      ...(warning ? { warning } : {}),
      ...(isTentative ? { coverage: "tentative" as const } : {}),
      normalizedName,
      sourceOrder: "",
    });
  }

  for (const pantryItem of pantryItems) {
    if (!selectedPantryItemIds.has(pantryItem.id) || mergedPantryItemIds.has(pantryItem.id)) {
      continue;
    }
    const { normalizedName, displayName: name } = ingredientName(pantryItem);
    lines.push({
      id: `manual:${JSON.stringify([pantryItem.id])}`,
      name,
      quantity: "",
      unit: pantryItem.unit?.trim().replace(/\s+/g, " ") ?? "",
      recipeIds: [],
      pantryItemId: pantryItem.id,
      calculation: "manual",
      normalizedName,
      sourceOrder: pantryItem.id,
    });
  }

  return lines
    .sort((left, right) =>
      compareText(left.name.toLowerCase(), right.name.toLowerCase()) ||
      compareText(left.normalizedName, right.normalizedName) || compareText(left.sourceOrder, right.sourceOrder))
    .map(stripSortFields);
}
