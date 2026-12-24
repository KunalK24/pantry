import type { GroceryItem, GroceryStoreAmount } from "@pantry/shared/grocery";
import { isManualGroceryItem } from "@pantry/shared/grocery";

import {
  add,
  compare,
  countUnits,
  divide,
  formatQuantity,
  ingredientAmount,
  measurementUnits,
  multiplyRational,
  normalizeUnit,
  packageUnits,
  parseQuantity,
  rational,
  unitFor,
  type RationalMultiplier,
} from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { storeProduct, type StorePack, type StoreProduct } from "@/lib/store-catalog";

type Amount = { count: RationalMultiplier; unit: string };

const whole = (value: bigint): RationalMultiplier => ({ numerator: value, denominator: BigInt(1) });
const ONE = whole(BigInt(1));
const FOUR = whole(BigInt(4));
/** A staple is only worth buying for a need above this share of its smallest pack. */
const STAPLE_SHARE = rational(BigInt(1), BigInt(4))!;

const roundUp = ({ numerator, denominator }: RationalMultiplier) =>
  whole((numerator + denominator - BigInt(1)) / denominator);
const withUnit = (quantity: string, unit: string) => [quantity, unit].filter(Boolean).join(" ");

/** Read a saved amount, such as "2 1/6" cups or "1/2 bunch + 5 Tbsp". Null if any part has no number. */
function readAmounts(quantity: string, unit: string): Amount[] | null {
  const parts = quantity.split(" + ").map((part) => {
    const match = /^(\d+ \d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s+(.*))?$/u.exec(part.trim());
    const count = match && parseQuantity(match[1]);
    return count && count.numerator > BigInt(0) ? { count, unit: match[2] ?? unit } : null;
  });
  return parts.every((part) => part !== null) ? parts : null;
}

/** More packs than this are a nuisance to carry, so a larger size is better even with more left over. */
const MAX_SMALL_PACKS = whole(BigInt(3));

/** One pack if any size covers the need, otherwise a few of the size that leaves the least over. */
function choosePack(name: string, need: RationalMultiplier, packs: readonly StorePack[]) {
  const choices = packs.map((pack) => {
    const size = ingredientAmount({ name, quantity: pack.amount, unit: pack.unit })!.quantity;
    const count = roundUp(divide(need, size));
    return { pack, size, count, total: multiplyRational(size, count) };
  });
  const few = choices.filter(({ count }) => compare(count, MAX_SMALL_PACKS) <= 0);
  return choices.find(({ count }) => compare(count, ONE) === 0) ??
    (few.length ? few : choices.slice(-1)).reduce((best, choice) => compare(choice.total, best.total) <= 0 ? choice : best);
}

function buyPacks(name: string, product: StoreProduct, amounts: Amount[]): GroceryStoreAmount | null {
  let need = whole(BigInt(0));
  for (const { count, unit } of amounts) {
    const amount = ingredientAmount({ name, quantity: formatQuantity(count), unit });
    if (amount?.normalizedUnit !== product.base) {
      return null;
    }
    need = add(need, amount.quantity);
  }

  const { pack, size, count } = choosePack(name, need, product.packs);
  const isPlural = compare(count, ONE) > 0;
  const packAmount = parseQuantity(pack.amount)!;
  const total = formatQuantity(multiplyRational(packAmount, count));
  const unit = measurementUnits.has(pack.unit) || !pack.unit ? pack.unit : unitFor(pack.unit, isPlural);
  return {
    quantity: total,
    unit,
    text: pack.name
      ? `${formatQuantity(count)} ${unitFor(pack.name, isPlural)} (${withUnit(pack.amount, pack.unit)}${isPlural ? " each" : ""})`
      : withUnit(total, unit),
    ...(product.isStaple && compare(need, multiplyRational(size, STAPLE_SHARE)) <= 0 ? { isCheck: true as const } : {}),
  };
}

/** Round up to an amount that is easy to buy: whole items and packages, or quarters of a measure. */
function roundAmount({ count, unit }: Amount): { quantity: string; unit: string } {
  const normalized = normalizeUnit(unit);
  const counted = countUnits.has(normalized) || packageUnits.has(normalized);
  const measurement = measurementUnits.get(normalized);
  if (!counted && !measurement && normalized) {
    return { quantity: formatQuantity(count), unit };
  }
  const isSmall = /^(?:g|grams?|ml|milli.*|oz|ounces?|fl oz|fluid ounces?)$/u.test(normalized);
  if (measurement && !isSmall) {
    const rounded = count.denominator <= BigInt(4) ? count : divide(roundUp(multiplyRational(count, FOUR)), FOUR);
    return { quantity: formatQuantity(rounded), unit };
  }
  const rounded = roundUp(count);
  return {
    quantity: formatQuantity(rounded),
    unit: counted && compare(rounded, count) !== 0 ? unitFor(normalized, compare(rounded, ONE) > 0) : unit,
  };
}

/** What to buy for a calculated item, or undefined when its amount already says so. */
export function storeAmount(
  item: Pick<GroceryItem, "lineKey" | "name" | "baseQuantity" | "baseUnit">,
): GroceryStoreAmount | undefined {
  const amounts = isManualGroceryItem(item) ? null : readAmounts(item.baseQuantity, item.baseUnit);
  if (!amounts) {
    return undefined;
  }

  const product = storeProduct(identifyIngredient(item.name).normalizedName);
  const packed = product && buyPacks(item.name, product, amounts);
  if (packed) {
    return packed.text === withUnit(item.baseQuantity, item.baseUnit) ? undefined : packed;
  }

  const rounded = amounts.map(roundAmount);
  const text = rounded.map(({ quantity, unit }) => withUnit(quantity, unit)).join(" + ");
  if (text === withUnit(item.baseQuantity, item.baseUnit)) {
    return undefined;
  }
  return rounded.length === 1 ? { ...rounded[0], text } : { quantity: text, unit: "", text };
}
