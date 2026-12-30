import { isCount, isNullableString, isObject } from "./guards";
import { estimateUseBy, usualLocation } from "./shelf-life";

/** Photos of one receipt that can be read together. */
export const MAX_RECEIPT_PHOTOS = 4;
export const MAX_RECEIPT_LINES = 200;

export type LeftOutReason = "nonfood" | "refund" | "discount" | "fee";

/** One thing on a receipt. The same product printed twice is one line. */
export type ReceiptLine = {
  id: number;
  /** The wording as printed, without its price or codes. */
  text: string;
  /** The amount as printed, such as "2 @ 3.99". */
  printedAmount: string;
  /** How many times this product was printed. */
  timesPrinted: number;
  kind: "food" | "leftOut" | "unreadable";
  leftOutReason: LeftOutReason | null;
  name: string;
  /** What the person should look at, or null when the line was clear. */
  check: "name" | "amount" | null;
  quantity: string;
  unit: string;
  brand: string | null;
  packageQuantity: string | null;
  packageUnit: string | null;
  location: string | null;
  /** Set when this person already decided about the same line at this store. */
  remembered: "details" | "leftOut" | null;
};

export type ReceiptScan = { store: string | null; lines: ReceiptLine[] };

export type ReceiptPantryMatch = {
  id: string;
  name: string;
  quantity: string;
  unit: string | null;
  location: string | null;
  expiresOn: string | null;
};

export type ReceiptMatches = {
  rows: { id: number; pantry: ReceiptPantryMatch[]; suggestedId: string | null }[];
  /** The grocery list these purchases can tick off, and what on it was bought. */
  list: { id: string; name: string; items: { rowId: number; lineKey: string; purchaseInstanceId: string; name: string }[] } | null;
};

export type ReceiptSaveResult = { added: number; updated: number; tickedOff: number };

/** A line while someone is reviewing it. */
export type ReceiptRow = {
  id: number;
  line: ReceiptLine;
  name: string;
  quantity: string;
  unit: string;
  packageQuantity: string;
  packageUnit: string;
  /** Null until someone picks one, so the usual place is used. */
  location: string | null;
  /** Null until someone picks or clears a date, so the estimate is used. */
  expiresOn: string | null;
  /** The pantry item to add to, "" for a new item, or null until someone chooses. */
  pantryItemId: string | null;
  selected: boolean;
  /** They said an uncertain line is right. */
  isConfirmed: boolean;
};

const clean = (value: string) => value.trim().replace(/\s+/gu, " ");

export function receiptRows(scan: ReceiptScan): ReceiptRow[] {
  return scan.lines.map((line) => ({
    id: line.id,
    line,
    name: line.name,
    quantity: line.quantity,
    unit: line.unit,
    packageQuantity: line.packageQuantity ?? "",
    packageUnit: line.packageUnit ?? "",
    location: null,
    expiresOn: null,
    pantryItemId: null,
    selected: line.kind === "food" && line.name !== "" && line.remembered !== "leftOut",
    isConfirmed: false,
  }));
}

/** Applies an edit. A new name or amount can no longer be assumed to match the same pantry item. */
export function changeReceiptRow(row: ReceiptRow, change: Partial<ReceiptRow>): ReceiptRow {
  const isDifferentItem = ["name", "unit", "packageQuantity", "packageUnit"].some((field) => field in change);
  return {
    ...row,
    ...(isDifferentItem ? { pantryItemId: null } : {}),
    // Typing a name for a line that was left out or unreadable means they want it.
    ...(change.name?.trim() && !row.name.trim() ? { selected: true } : {}),
    ...change,
  };
}

/** Lines keep their group while they are edited, so nothing jumps around the screen. */
export function groupReceiptRows(rows: ReceiptRow[]) {
  const needsLook = ({ line }: ReceiptRow) => line.kind === "unreadable" || (line.kind === "food" && line.check !== null);
  return {
    check: rows.filter(needsLook),
    ready: rows.filter((row) => row.line.kind === "food" && !needsLook(row)),
    leftOut: rows.filter(({ line }) => line.kind === "leftOut"),
  };
}

export function isRowUncertain(row: ReceiptRow): boolean {
  if (row.isConfirmed || row.line.kind === "leftOut") return false;
  if (row.line.kind === "unreadable") return !row.name.trim();
  if (row.line.check === "name") return clean(row.name) === row.line.name;
  return row.line.check === "amount" && row.quantity === row.line.quantity && row.unit === row.line.unit;
}

export function rowLocation(row: ReceiptRow): string {
  if (row.location !== null) return row.location;
  const readName = clean(row.name) === row.line.name ? row.line.location : null;
  return readName ?? usualLocation(row.name) ?? "";
}

export function rowUseBy(row: ReceiptRow, today: string): string {
  return row.expiresOn ?? estimateUseBy({ name: row.name, unit: row.unit, location: rowLocation(row) }, today);
}

/** The pantry item a row will be added to, or null for a new one. */
export function rowPantryTarget(row: ReceiptRow, matches: ReceiptMatches | null): ReceiptPantryMatch | null {
  const match = matches?.rows.find(({ id }) => id === row.id);
  const targetId = row.pantryItemId ?? match?.suggestedId;
  return match?.pantry.find(({ id }) => id === targetId) ?? null;
}

/** The grocery items that saving will tick off, for the rows still selected. */
export function receiptTicks(rows: ReceiptRow[], matches: ReceiptMatches | null) {
  const selected = new Set(rows.filter((row) => row.selected).map(({ id }) => id));
  return matches?.list?.items.filter(({ rowId }) => selected.has(rowId)) ?? [];
}

/** What stops a row from being saved, or null. */
export function receiptRowError(row: ReceiptRow): string | null {
  const name = clean(row.name);
  if (!name) return "Enter a name, or untick this line.";
  if (name.length > 200) return "Use a name up to 200 characters.";
  if (row.quantity.trim().length > 100 || row.unit.trim().length > 100) return "Use an amount and unit up to 100 characters.";
  const size = row.packageQuantity.trim();
  if (Boolean(size) !== Boolean(row.packageUnit)) return "Enter a size and its unit together.";
  if (size && !(/^\d+(?:\.\d+)?$/u.test(size) && Number(size) > 0 && size.length <= 20)) return "Enter the size as a number, such as 16.";
  return null;
}

/** What to look up again when a row changes. */
export function receiptMatchRequest(rows: ReceiptRow[], groceryListId?: string) {
  return {
    ...(groceryListId ? { groceryListId } : {}),
    rows: rows.filter((row) => row.selected && !receiptRowError(row)).map((row) => ({
      id: row.id,
      name: clean(row.name),
      quantity: row.quantity.trim(),
      unit: row.unit.trim(),
      packageQuantity: row.packageQuantity.trim() || null,
      packageUnit: row.packageUnit || null,
      location: rowLocation(row) || null,
    })),
  };
}

/** Whether a line has enough wording to know it again. A smudged "355ML" could be anything next time. */
function isRecognisable(text: string): boolean {
  const words = text.split(/\s+/u).filter((word) => !/\d/u.test(word)).join("");
  return !text.includes("?") && (words.match(/\p{L}/gu) ?? []).length >= 3;
}

export type ReceiptCorrection = {
  receiptText: string;
  /** Empty when the name still needs checking next time. */
  name: string;
  isLeftOut: boolean;
  /** Only the details they changed. Empty means they cleared it. */
  unit?: string;
  packageQuantity?: string;
  packageUnit?: string;
  location?: string;
};

/** The unit, size and place they chose. How many they bought is about this trip, so it is not kept. */
function changedDetails(row: ReceiptRow): Pick<ReceiptCorrection, "unit" | "packageQuantity" | "packageUnit" | "location"> {
  const { line } = row;
  const [unit, packageQuantity] = [row.unit.trim(), row.packageQuantity.trim()];
  const location = rowLocation(row);
  return {
    ...(unit !== line.unit ? { unit } : {}),
    ...(packageQuantity !== (line.packageQuantity ?? "") || row.packageUnit !== (line.packageUnit ?? "")
      ? { packageQuantity, packageUnit: row.packageUnit } : {}),
    ...(location !== rowLocation({ ...row, location: null }) ? { location } : {}),
  };
}

/** Only decisions worth repeating: a name or detail they changed or confirmed, or a line they brought back or left out. */
function corrections(rows: ReceiptRow[]): ReceiptCorrection[] {
  return rows.flatMap((row): ReceiptCorrection[] => {
    const { line } = row;
    if (!isRecognisable(line.text)) return [];
    const name = clean(row.name);
    if (row.selected) {
      const details = changedDetails(row);
      const isDecision = name !== line.name || row.isConfirmed || line.kind !== "food" || line.remembered === "leftOut" ||
        Object.keys(details).length > 0;
      const isNameUnchecked = line.check === "name" && isRowUncertain(row);
      return isDecision ? [{ receiptText: line.text, name: isNameUnchecked ? "" : name, isLeftOut: false, ...details }] : [];
    }
    return line.kind === "food" && line.remembered !== "leftOut" && name
      ? [{ receiptText: line.text, name, isLeftOut: true }] : [];
  });
}

export function receiptSaveRequest({ scanId, store, rows, matches, isTickingOff, today }: {
  /** Made once per scan, so sending the same save twice adds nothing twice. */
  scanId: string;
  store: string | null;
  rows: ReceiptRow[];
  matches: ReceiptMatches | null;
  isTickingOff: boolean;
  today: string;
}) {
  const ticks = isTickingOff ? receiptTicks(rows, matches) : [];
  return {
    scanId,
    store,
    items: rows.filter((row) => row.selected).map((row) => {
      const target = rowPantryTarget(row, matches);
      return {
        rowId: row.id,
        name: clean(row.name),
        quantity: row.quantity.trim(),
        unit: row.unit.trim(),
        // Undefined lets the server look for a brand in a name the person typed.
        ...(row.line.brand ? { brand: row.line.brand } : {}),
        packageQuantity: row.packageQuantity.trim() || null,
        packageUnit: row.packageUnit || null,
        location: rowLocation(row) || null,
        expiresOn: rowUseBy(row, today) || null,
        ...(target ? { pantryItemId: target.id } : {}),
      };
    }),
    corrections: corrections(rows),
    ...(ticks.length && matches?.list ? {
      groceryList: { id: matches.list.id, ticks: ticks.map(({ rowId, lineKey, purchaseInstanceId }) => ({ rowId, lineKey, purchaseInstanceId })) },
    } : {}),
  };
}

const things = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The words both apps use, so scanning reads the same everywhere. */
export const receiptText = {
  action: "Scan receipt",
  title: "Scan a receipt",
  intro: "Photograph the whole receipt, flat and in good light. For a long one, add more photos from top to bottom that overlap a little.",
  disclosure: "Your photos are sent to Google Gemini to read the items. Pantry doesn’t keep them. Cover card numbers, names and addresses first.",
  addPhoto: "Add another photo",
  read: "Read receipt",
  reading: "Reading your receipt. A long one can take a minute.",
  reviewHint: "Everything ticked will be added. Fix anything that looks wrong.",
  checkTitle: "Check these",
  readyTitle: "Ready to add",
  leftOutTitle: "Left out",
  leftOutHint: "Not food, or not kept. Tick anything that belongs in your pantry.",
  looksRight: "Looks right",
  seePhotos: (count: number) => count > 1 ? "See photos" : "See photo",
  photoTitle: (count: number) => count > 1 ? "Your photos" : "Your photo",
  rescan: "Scan another receipt",
  nothingRead: "No items could be read. Try again with the receipt flat, in good light and filling the photo.",
  noFood: "No food was found on this receipt. Check what was left out below.",
  saveFailed: "This didn’t save. Your list is still here, so you can try again.",
  nothingSelected: "Tick at least one item to add.",
  needsFixing: "Fix the marked lines before adding.",
  discardTitle: "Discard this receipt?",
  discardHint: "Nothing has been added to your pantry yet.",
  addLabel: (count: number) => count ? `Add ${things(count, "item")} to pantry` : "Add to pantry",
  tickOff: (listName: string) => `Tick these off “${listName}”`,
  notReceipt: "This doesn’t look like a grocery receipt. Take a photo of the printed receipt and try again.",
} as const;

/** The original wording, shown under each suggestion. */
export function printedLineText({ text, printedAmount, timesPrinted }: ReceiptLine): string {
  return [text, printedAmount, timesPrinted > 1 ? `printed ${timesPrinted} times` : ""].filter(Boolean).join(" · ");
}

/** Why a row needs a look or was left out, in a few words. */
export function receiptRowNote(row: ReceiptRow): string | null {
  const { line } = row;
  if (line.kind === "leftOut") {
    const reasons: Record<LeftOutReason, string> = { nonfood: "Not food", refund: "Voided or refunded", discount: "Discount", fee: "Fee or deposit" };
    return line.leftOutReason ? reasons[line.leftOutReason] : null;
  }
  if (isRowUncertain(row)) {
    return line.kind === "unreadable" ? "We couldn’t read this line. Type what it is, or leave it unticked."
      : line.check === "amount" ? "Check the amount" : "Check the name";
  }
  if (line.remembered === "leftOut") return "You left this out last time";
  return line.remembered === "details" ? "Filled in the way you did last time" : null;
}

const PLURAL_UNITS: Readonly<Record<string, string>> = {
  bag: "bags", bottle: "bottles", box: "boxes", bunch: "bunches", can: "cans", carton: "cartons", jar: "jars", loaf: "loaves",
  package: "packages", packet: "packets", pouch: "pouches",
};

/** An amount and its unit, such as "1 carton" or "2 cartons". */
function countText(quantity: string, unit: string): string {
  const [count, name] = [quantity.trim(), unit.trim()];
  return [count, Number(count) > 1 ? PLURAL_UNITS[name] ?? name : name].filter(Boolean).join(" ");
}

export function receiptAmountText(row: ReceiptRow): string {
  const amount = countText(row.quantity, row.unit);
  const size = row.packageQuantity.trim() && row.packageUnit ? `${row.packageQuantity.trim()} ${row.packageUnit}` : "";
  return amount && size ? `${amount} (${size})` : amount || size || "No amount";
}

export function receiptPantryMatchText(match: ReceiptPantryMatch): string {
  const has = countText(match.quantity, match.unit ?? "");
  return [`Add to your ${match.name}`, `has ${has}`, match.location].filter(Boolean).join(" · ");
}

export function receiptSavedText({ added, updated, tickedOff }: ReceiptSaveResult): string {
  return [
    added ? `${things(added, "item")} added to your pantry.` : null,
    updated ? `${things(updated, "item")} you already had ${updated === 1 ? "was" : "were"} topped up.` : null,
    tickedOff ? `${things(tickedOff, "item")} ticked off your grocery list.` : null,
  ].filter(Boolean).join(" ");
}

const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T =>
  typeof value === "string" && options.some((option) => option === value);

function isReceiptLine(value: unknown): value is ReceiptLine {
  return isObject(value) && isCount(value.id) && typeof value.text === "string" && typeof value.printedAmount === "string" &&
    isCount(value.timesPrinted) && isOneOf(value.kind, ["food", "leftOut", "unreadable"]) &&
    (value.leftOutReason === null || isOneOf(value.leftOutReason, ["nonfood", "refund", "discount", "fee"])) &&
    typeof value.name === "string" && (value.check === null || isOneOf(value.check, ["name", "amount"])) &&
    typeof value.quantity === "string" && typeof value.unit === "string" && isNullableString(value.brand) &&
    isNullableString(value.packageQuantity) && isNullableString(value.packageUnit) && isNullableString(value.location) &&
    (value.remembered === null || isOneOf(value.remembered, ["details", "leftOut"]));
}

export function isReceiptScanResponse(value: unknown): value is { scan: ReceiptScan } {
  return isObject(value) && isObject(value.scan) && isNullableString(value.scan.store) &&
    Array.isArray(value.scan.lines) && value.scan.lines.every(isReceiptLine);
}

function isPantryMatch(value: unknown): value is ReceiptPantryMatch {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" && typeof value.quantity === "string" &&
    isNullableString(value.unit) && isNullableString(value.location) && isNullableString(value.expiresOn);
}

export function isReceiptMatches(value: unknown): value is ReceiptMatches {
  return isObject(value) && Array.isArray(value.rows) &&
    value.rows.every((row) => isObject(row) && isCount(row.id) && Array.isArray(row.pantry) && row.pantry.every(isPantryMatch) &&
      isNullableString(row.suggestedId)) &&
    (value.list === null || isObject(value.list) && typeof value.list.id === "string" && typeof value.list.name === "string" &&
      Array.isArray(value.list.items) && value.list.items.every((item) => isObject(item) && isCount(item.rowId) &&
        typeof item.lineKey === "string" && typeof item.purchaseInstanceId === "string" && typeof item.name === "string"));
}

export function isReceiptSaveResult(value: unknown): value is ReceiptSaveResult {
  return isObject(value) && isCount(value.added) && isCount(value.updated) && isCount(value.tickedOff);
}

/** Leaves out matches found for a line before it was edited, until it is looked up again. */
export function matchesForRows(
  matches: ReceiptMatches | null,
  asked: ReturnType<typeof receiptMatchRequest> | null,
  current: ReturnType<typeof receiptMatchRequest>,
): ReceiptMatches | null {
  if (!matches || !asked) return null;
  const askedRows = new Map(asked.rows.map((row) => [row.id, JSON.stringify(row)]));
  const same = new Set(current.rows.filter((row) => askedRows.get(row.id) === JSON.stringify(row)).map(({ id }) => id));
  return {
    rows: matches.rows.filter(({ id }) => same.has(id)),
    list: matches.list && { ...matches.list, items: matches.list.items.filter(({ rowId }) => same.has(rowId)) },
  };
}
