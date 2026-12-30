import { MAX_RECEIPT_LINES, type LeftOutReason, type ReceiptLine } from "@pantry/shared/receipt";
import { usualLocation } from "@pantry/shared/shelf-life";
import { z } from "zod";

import { add, formatExactQuantity, packageUnits, parseQuantity } from "@/lib/grocery-list";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";

const text = (max: number) => z.string().transform((value) => value.trim().replace(/\s+/gu, " ").slice(0, max)).catch("");
const kinds = ["food", "nonfood", "refund", "discount", "fee", "unreadable"] as const;

/** A line as the AI read it. One odd field is dropped instead of losing the whole receipt. */
const readLineSchema = z.object({
  text: text(200),
  amount: text(60),
  kind: z.enum(kinds).catch("unreadable"),
  name: text(200),
  isSure: z.boolean().catch(false),
  count: z.number().catch(1),
  brand: text(100),
  size: z.number().catch(0),
  sizeUnit: text(10),
  packCount: z.number().catch(1),
  container: text(20),
  storage: z.enum(["fridge", "freezer", "pantry", ""]).catch(""),
});
type ReadLine = z.infer<typeof readLineSchema>;

export const receiptAnswerSchema = z.object({
  isReceipt: z.boolean(),
  store: text(100),
  lines: z.array(z.unknown()).transform((lines) => lines.flatMap((line) => {
    const read = readLineSchema.safeParse(line);
    return read.success ? [read.data] : [];
  })),
});
export type ReceiptAnswer = z.infer<typeof receiptAnswerSchema>;

/** Payment, account and cashier details, which must not leave this function even if the AI copied them. */
const PRIVATE_LINE = /\b(?:visa|mastercard|master card|amex|american express|discover|debit|credit|card|acct|account|auth(?:orization)?|approval|aid[:\s]+a0\w+|cashier|member(?:ship)?\s*(?:id|no|number)|loyalty|rewards?\s*(?:id|no|number)|phone|tel|change due|subtotal|sub total|total|sales tax|tax)\b|\b(?:member(?:ship)?|rewards?)\s*#/iu;
const NUMBER_CODE = /(?:[*xX•#]{2,}[\s-]?\d{2,}|\b\d{5,}[A-Z]?\b|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/gu;

function withoutCodes(value: string): string {
  return value.replace(NUMBER_CODE, " ").trim().replace(/\s+/gu, " ");
}

/** The same wording for matching, however the printer spaced it. */
export function receiptTextKey(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/gu, "").slice(0, 200);
}

/** The chain without its branch, so every branch shares what a person taught Pantry. */
export function receiptStoreKey(store: string | null): string {
  return (store ?? "").toLowerCase().normalize("NFD").replace(/(?:\s+#?|#)\d{2,}.*$/u, "")
    .replace(/\b(?:supercenter|supermarkets?|neighborhood market|stores?|wholesale|market)\b/gu, "")
    .replace(/[^a-z0-9]+/gu, "").slice(0, 100);
}

const weightUnits: Readonly<Record<string, string>> = {
  lb: "lb", lbs: "lb", "lb.": "lb", kg: "kg", kgs: "kg", g: "g", oz: "oz",
};

type PrintedAmount = { count: number } | { weight: string; unit: string };

/** Reads how much was bought from the receipt's own wording, and never takes a price for an amount. */
export function readPrintedAmount(printed: string): PrintedAmount | null {
  const value = printed.toLowerCase().replace(/,(?=\d{1,3}\b)/gu, ".");
  // "1.24 lb @ 0.59/lb" is a weight. "0.59/lb" and "$0.59 lb" are prices.
  const weight = /(?<![$\d./@]\s*)(\d+(?:\.\d+)?|\.\d+)\s*(lbs?|kgs?|g|oz)\b/u.exec(value);
  if (weight && Number(weight[1]) > 0) {
    return { weight: String(Number(weight[1])), unit: weightUnits[weight[2]] };
  }
  // "1.5 @ 3.99/lb" leaves the unit to its price.
  const pricedByWeight = /^(\d*\.\d+)\s*(?:@|x)\s*\$?\d*\.?\d+\s*\/?\s*(lb|kg)\b/u.exec(value);
  if (pricedByWeight) {
    return { weight: String(Number(pricedByWeight[1])), unit: pricedByWeight[2] };
  }
  const count = /^(?:qty\.?:?\s*)?(\d{1,3})(?:\.0+)?\s*(?:@|x\b|x(?=\s*\$?\d)|at\b|ea\b|pcs?\b|$)/u.exec(value)
    ?? /^x\s*(\d{1,3})$/u.exec(value) ?? /\bqty\.?:?\s*(\d{1,3})\b/u.exec(value);
  return count && Number(count[1]) > 0 ? { count: Number(count[1]) } : null;
}

const sizeUnits: Readonly<Record<string, { unit: string; factor: number }>> = {
  oz: { unit: "oz", factor: 1 }, "fl oz": { unit: "fl oz", factor: 1 }, lb: { unit: "lb", factor: 1 }, g: { unit: "g", factor: 1 },
  kg: { unit: "kg", factor: 1 }, ml: { unit: "ml", factor: 1 }, l: { unit: "l", factor: 1 },
  gal: { unit: "fl oz", factor: 128 }, qt: { unit: "fl oz", factor: 32 }, pt: { unit: "fl oz", factor: 16 },
};
/** Receipts print plain "OZ" for liquids too, where it means fluid ounces. */
const LIQUID = /\b(?:broth|stock|milk|half and half|(?:heavy|whipping|light|coffee) cream|creamer|juice|water|soda|cola|kombucha|lemonade|beer|wine|oil|vinegar|soy sauce)$/iu;
const pieceUnits: Readonly<Record<string, number>> = { ct: 1, dozen: 12 };

/** Whether the receipt really shows this size, since the AI knows usual sizes that were never printed. */
function isSizePrinted(line: ReadLine): boolean {
  const printed = `${line.text} ${line.amount}`.toLowerCase();
  if (printed.replace(/(?<!\d)\./gu, "0.").split(/[^\d.]+/u).some((part) => part !== "" && Number(part) === line.size)) {
    return true;
  }
  const wording: Readonly<Record<string, RegExp>> = {
    gal: /g(?:a?l|allon)/u, qt: /q(?:t|uart)/u, pt: /p(?:t|int)/u, dozen: /d(?:o?z|ozen)/u, lb: /lb|pound/u,
  };
  if (line.size === 0.5 && line.sizeUnit === "gal" && /\bhg\b/u.test(printed)) {
    return true;
  }
  const isHalf = line.size === 0.5 && /1\/2|half|hlf|\bhf\b/u.test(printed);
  return (line.size === 1 || isHalf) && (wording[line.sizeUnit]?.test(printed) ?? false);
}

type Amount = Pick<ReceiptLine, "quantity" | "unit" | "packageQuantity" | "packageUnit"> & { isClear: boolean };

function lineAmount(line: ReadLine): Amount {
  const printed = readPrintedAmount(line.amount);
  if (printed && "weight" in printed) {
    return { quantity: printed.weight, unit: printed.unit, packageQuantity: null, packageUnit: null, isClear: true };
  }
  const readCount = Number.isInteger(line.count) && line.count > 0 && line.count < 1000 ? line.count : 1;
  const count = printed?.count ?? readCount;
  // Without a printed amount, one line is one purchase. Anything else is worth a look.
  const isClear = printed ? readCount === count || readCount === 1 : readCount === 1 && line.amount === "";
  const hasSize = line.size > 0 && line.size <= 5000 && isSizePrinted(line);
  const packs = Number.isInteger(line.packCount) && line.packCount > 1 && line.packCount <= 200 &&
    new RegExp(`(?<!\\d)${line.packCount}(?!\\d)`, "u").test(line.text) ? line.packCount : 1;
  const pieces = pieceUnits[line.sizeUnit];
  if (hasSize && pieces) {
    // "3PK" can be read as both a pack and a number of pieces, but it was printed once.
    const isSameNumber = packs === line.size && (line.text.match(new RegExp(`(?<!\\d)${packs}(?!\\d)`, "gu")) ?? []).length < 2;
    return { quantity: String(count * (isSameNumber ? 1 : packs) * line.size * pieces), unit: "", packageQuantity: null, packageUnit: null, isClear };
  }
  const sizeUnit = line.sizeUnit === "oz" && LIQUID.test(line.name) ? "fl oz" : line.sizeUnit;
  const size = hasSize ? sizeUnits[sizeUnit] : undefined;
  const word = line.container.toLowerCase();
  const container = packageUnits.get(word) ?? (["loaf", "bunch"].includes(word) ? word : "");
  return {
    quantity: String(count * packs),
    unit: container || (size || packs > 1 ? "package" : ""),
    packageQuantity: size ? String(Number((line.size * size.factor).toFixed(3))) : null,
    packageUnit: size?.unit ?? null,
    isClear,
  };
}

const leftOutReasons: Readonly<Record<string, LeftOutReason>> = { nonfood: "nonfood", refund: "refund", discount: "discount", fee: "fee" };
const storageNames = { fridge: "Fridge", freezer: "Freezer", pantry: "Pantry", "": null } as const;

/** The AI sometimes copies shorthand it cannot work out, such as "ZQ BRV PST", as the name. */
function isOnlyShorthand({ text, name, isSure }: ReadLine): boolean {
  return !isSure && receiptTextKey(name) === receiptTextKey(text) && /(?:^|\s)[b-df-hj-np-tv-xz]{2,}(?:\s|$)/iu.test(name);
}

function toReceiptLine(line: ReadLine, id: number): ReceiptLine {
  const name = titleCaseIngredientName(withoutCodes(line.name)).slice(0, 200);
  const { isClear, ...amount } = lineAmount(line);
  const leftOutReason = leftOutReasons[line.kind] ?? null;
  const kind = leftOutReason ? "leftOut" : line.kind === "food" && name && !isOnlyShorthand(line) ? "food" : "unreadable";
  return {
    id,
    text: withoutCodes(line.text),
    printedAmount: withoutCodes(line.amount),
    timesPrinted: 1,
    kind,
    leftOutReason,
    // What an unreadable line might have been is a guess, so it is not passed on.
    name: kind === "unreadable" ? "" : name,
    check: kind !== "food" ? null : !line.isSure ? "name" : isClear ? null : "amount",
    ...amount,
    brand: withoutCodes(line.brand) || null,
    location: storageNames[line.storage] ?? usualLocation(name),
    remembered: null,
  };
}

function sum(left: string, right: string): string | null {
  const [first, second] = [parseQuantity(left), parseQuantity(right)];
  return first && second ? formatExactQuantity(add(first, second)) : null;
}

/** Decimals read better than fractions for a weight, such as 2.13 lb. */
function sumAmounts(left: string, right: string): string | null {
  return /\./u.test(left + right) ? String(Number((Number(left) + Number(right)).toFixed(3))) : sum(left, right);
}

const REFUND_WORD = /\b(?:rtn|rtrn|return(?:ed)?|void(?:ed)?|refund(?:ed)?)\b/giu;

/** A returned item is printed twice: bought, then returned. The AI does not always cancel the first one. */
function cancelReturned(lines: ReceiptLine[]): ReceiptLine[] {
  const productKey = (line: ReceiptLine) => receiptTextKey(line.text.replace(REFUND_WORD, " "));
  const refunds = lines.filter((line) => line.leftOutReason === "refund" && productKey(line));
  return lines.map((line) => {
    const matching = refunds.filter((refund) => productKey(refund) === receiptTextKey(line.text));
    const isStillBought = line.kind !== "food" || matching.length !== 1 || matching[0].timesPrinted > 1 || matching[0].id < line.id;
    if (isStillBought) {
      return line;
    }
    return line.quantity === "1" && line.timesPrinted === 1
      ? { ...line, kind: "leftOut", leftOutReason: "refund", check: null }
      // Some of several came back, so how many are left is for the person to say.
      : { ...line, check: line.check ?? "amount" };
  });
}

/** Turns the AI's answer into lines to review. Everything countable is worked out here, not by the AI. */
export function toReceiptLines(answer: ReceiptAnswer): ReceiptLine[] {
  const lines: ReceiptLine[] = [];
  for (const read of answer.lines) {
    if ((!read.text && !read.name) || (read.kind !== "food" && PRIVATE_LINE.test(read.text))) {
      continue;
    }
    const line = toReceiptLine(read, lines.length);
    // A coupon can be nothing but item numbers, which are no use to anyone.
    if (line.kind === "leftOut" && !/\p{L}/u.test(line.text)) {
      continue;
    }
    const key = receiptTextKey(line.text);
    const same = key && line.kind !== "unreadable" ? lines.find((other) => other.kind === line.kind &&
      other.leftOutReason === line.leftOutReason && receiptTextKey(other.text) === key && other.unit === line.unit &&
      other.packageQuantity === line.packageQuantity && other.packageUnit === line.packageUnit) : undefined;
    const quantity = same ? sumAmounts(same.quantity, line.quantity) : null;
    if (same && quantity) {
      same.quantity = quantity;
      same.timesPrinted += 1;
      same.printedAmount = [same.printedAmount, line.printedAmount].filter(Boolean).join(", ").slice(0, 200);
      same.check ??= line.name === same.name ? line.check : "name";
    } else if (lines.length < MAX_RECEIPT_LINES) {
      lines.push(line);
    }
  }
  return cancelReturned(lines);
}
