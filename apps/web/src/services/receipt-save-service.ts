import { createHash } from "node:crypto";

import { isReceiptSaveResult, type ReceiptMatches, type ReceiptPantryMatch, type ReceiptSaveResult } from "@pantry/shared/receipt";
import { shelfLifeDays } from "@pantry/shared/shelf-life";

import { AiJobStatus, AiJobType, Prisma } from "@/generated/prisma/client";
import { combineCompatibleIngredientQuantities, isPositiveIngredientQuantity } from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { assertContentAllowed, foodContent } from "@/lib/content-filter";
import { prisma } from "@/lib/prisma";
import type { ReceiptMatchInput, ReceiptSaveInput } from "@/schemas/receipt";
import { pantryItemData } from "@/services/pantry-item-service";
import { rememberCorrections } from "@/services/receipt-scan-service";

/** How long a repeated save is recognised as the same one. */
const SAVE_RECORD_TTL_MS = 24 * 60 * 60 * 1000;

type Lot = {
  name: string;
  quantity?: string | null;
  unit?: string | null;
  packageQuantity?: string | null;
  packageUnit?: string | null;
};

const sameSize = (left: Lot, right: Lot) =>
  Number(left.packageQuantity ?? 0) === Number(right.packageQuantity ?? 0) && (left.packageUnit ?? null) === (right.packageUnit ?? null);

/** The amount after adding a purchase to stock at home, or null when the two are not the same thing in the same packages. */
function combinedQuantity(stock: Lot, purchase: Lot): string | null {
  return identifyIngredient(stock.name, stock.unit).normalizedName === identifyIngredient(purchase.name, purchase.unit).normalizedName &&
    sameSize(stock, purchase) && purchase.quantity
    ? combineCompatibleIngredientQuantities(stock.quantity ?? null, stock.unit ?? null, purchase.quantity, purchase.unit ?? "") : null;
}

/** Words that describe a food on a receipt or a list without making it a different one to buy. */
const DESCRIPTIONS = new Set(`
  organic fresh large medium small extra jumbo baby whole reduced fat low lowfat nonfat skim 1% 2% vitamin d pasteurized
  hass gala fuji honeycrisp granny smith pink lady yellow red green white russet roma vine ripened grape cherry seedless english
  boneless skinless bone in skin on lean ground family pack thin thick cut sliced shredded mild medium sharp extra
  unsalted salted sweet cream grade a aa cage free range brown long grain old fashioned natural
`.trim().split(/\s+/u));
/** Descriptions that are a different purchase for these foods. */
const DISTINCT: Readonly<Record<string, RegExp>> = {
  onion: /\bgreen\b/u, potato: /\bsweet\b/u, pepper: /\b(?:white|red|green|ground)\b/u, bean: /\b(?:green|white|red)\b/u,
  cream: /\b(?:sweet|whole)\b/u, tomato: /\bground\b/u, beef: /\bground\b/u, turkey: /\bground\b/u, chicken: /\bground\b/u, pork: /\bground\b/u,
};

/** How well a purchase fits a grocery item: 2 for the same ingredient, 1 for the same food described differently, 0 for neither. */
export function groceryFit(listName: string, bought: string): 0 | 1 | 2 {
  const [listed, purchased] = [listName, bought].map((name) => identifyIngredient(name).normalizedName);
  if (listed === purchased) {
    return 2;
  }
  const [listedWords, purchasedWords] = [listed.split(" "), purchased.split(" ")];
  const extra = [
    ...listedWords.filter((word) => !purchasedWords.includes(word)),
    ...purchasedWords.filter((word) => !listedWords.includes(word)),
  ];
  const food = listedWords.at(-1) ?? "";
  return food === purchasedWords.at(-1) && extra.every((word) => DESCRIPTIONS.has(word)) &&
    !DISTINCT[food]?.test(extra.join(" ")) ? 1 : 0;
}

/** Finds what each line could be added to at home, and what it ticks off the grocery list. */
export async function matchReceiptRows(userId: string, input: ReceiptMatchInput): Promise<ReceiptMatches> {
  const [stock, list] = await Promise.all([
    prisma.pantryItem.findMany({
      where: { userId },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      select: { id: true, name: true, quantity: true, unit: true, packageQuantity: true, packageUnit: true, location: true, expiresOn: true },
    }),
    prisma.groceryList.findFirst({
      where: { userId, ...(input.groceryListId ? { id: input.groceryListId } : {}) },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      select: {
        id: true, name: true, shoppingCycle: true,
        items: { where: { dismissed: false }, orderBy: { lineKey: "asc" }, select: { lineKey: true, name: true, purchaseInstanceId: true } },
        pantryTransfers: { select: { shoppingCycle: true, purchaseInstanceId: true } },
      },
    }),
  ]);

  const rows = input.rows.map((row) => {
    const pantry: ReceiptPantryMatch[] = stock.flatMap((item) => item.quantity && combinedQuantity(item, row) ? [{
      id: item.id, name: titleCaseIngredientName(item.name), quantity: item.quantity, unit: item.unit,
      location: item.location, expiresOn: item.expiresOn?.toISOString().slice(0, 10) ?? null,
    }] : []);
    // Food that goes off starts as a new item, so a fresh pack does not take on an old date.
    const keeps = shelfLifeDays(row) === null;
    const suggested = keeps ? pantry.find((item) => item.expiresOn === null) : undefined;
    return { id: row.id, pantry, suggestedId: suggested?.id ?? null };
  });
  if (!list) {
    return { rows, list: null };
  }

  const done = new Set(list.pantryTransfers.filter((entry) => entry.shoppingCycle === list.shoppingCycle).map((entry) => entry.purchaseInstanceId));
  const pairs = list.items.filter((item) => !done.has(item.purchaseInstanceId)).flatMap((item) => input.rows.flatMap((row) => {
    const fit = groceryFit(item.name, row.name);
    return fit ? [{ item, rowId: row.id, fit }] : [];
  })).sort((left, right) => right.fit - left.fit);
  const usedRows = new Set<number>();
  const usedItems = new Set<string>();
  const items = pairs.flatMap(({ item, rowId }) => {
    if (usedRows.has(rowId) || usedItems.has(item.lineKey)) {
      return [];
    }
    usedRows.add(rowId);
    usedItems.add(item.lineKey);
    return [{ rowId, lineKey: item.lineKey, purchaseInstanceId: item.purchaseInstanceId, name: titleCaseIngredientName(item.name) }];
  });
  return { rows, list: { id: list.id, name: list.name, items } };
}

/** The same for every attempt to save one scan, and shaped like the database's other ids. */
function saveRecordId(userId: string, scanId: string): string {
  return `c${createHash("sha256").update(`${userId}:${scanId}`).digest("hex").slice(0, 24)}`;
}

type Transaction = Prisma.TransactionClient;

async function addToPantry(transaction: Transaction, userId: string, items: ReceiptSaveInput["items"]) {
  const targetIds = [...new Set(items.flatMap((item) => item.pantryItemId ?? []))];
  const targets = targetIds.length ? await transaction.pantryItem.findMany({ where: { userId, id: { in: targetIds } } }) : [];
  const stock = new Map(targets.map((target) => [target.id, target]));
  const newQuantities = new Map<string, string>();
  const newItems: { rowId: number; data: Prisma.PantryItemCreateManyInput }[] = [];
  const pantryIds = new Map<number, string>();

  for (const { rowId, pantryItemId, ...item } of items) {
    const target = pantryItemId ? stock.get(pantryItemId) : undefined;
    const quantity = target && combinedQuantity({ ...target, quantity: newQuantities.get(target.id) ?? target.quantity }, item);
    if (target && quantity) {
      newQuantities.set(target.id, quantity);
      pantryIds.set(rowId, target.id);
    } else {
      // An item changed or deleted since the review cannot take the purchase, so it is kept on its own.
      newItems.push({ rowId, data: { userId, ...pantryItemData(item) } });
    }
  }

  for (const [id, quantity] of newQuantities) {
    await transaction.pantryItem.update({ where: { id }, data: { quantity }, select: { id: true } });
  }
  if (newItems.length) {
    // The new rows come back in the order they were given.
    const created = await transaction.pantryItem.createManyAndReturn({ data: newItems.map(({ data }) => data), select: { id: true } });
    created.forEach(({ id }, index) => pantryIds.set(newItems[index].rowId, id));
  }
  return { pantryIds, added: newItems.length, updated: newQuantities.size };
}

/** Ticks off what was bought and records it as moved to the pantry, so the list cannot add it again. */
async function tickOffGroceries(
  transaction: Transaction, userId: string, input: ReceiptSaveInput, pantryIds: ReadonlyMap<number, string>,
): Promise<number> {
  if (!input.groceryList) {
    return 0;
  }
  const { id: groceryListId, ticks } = input.groceryList;
  const list = await transaction.groceryList.findFirst({
    where: { id: groceryListId, userId },
    select: {
      shoppingCycle: true,
      items: { where: { dismissed: false, lineKey: { in: ticks.map((tick) => tick.lineKey) } }, select: { lineKey: true, purchaseInstanceId: true } },
    },
  });
  const current = new Map(list?.items.map((item) => [item.lineKey, item.purchaseInstanceId]));
  const bought = new Map(input.items.map((item) => [item.rowId, item]));
  // The list may have changed during the review. Whatever is gone from it needs no tick.
  const transfers = ticks.flatMap(({ rowId, lineKey, purchaseInstanceId }) => {
    const item = bought.get(rowId);
    const pantryItemId = pantryIds.get(rowId);
    return item && pantryItemId && current.get(lineKey) === purchaseInstanceId
      ? [{
          groceryListId, shoppingCycle: list!.shoppingCycle, purchaseInstanceId, lineKey, pantryItemId,
          quantity: item.quantity && isPositiveIngredientQuantity(item.quantity) ? item.quantity : "1", unit: item.unit ?? "",
        }] : [];
  });
  if (!transfers.length) {
    return 0;
  }
  await transaction.groceryPantryTransfer.createMany({ data: transfers, skipDuplicates: true });
  await transaction.groceryItem.updateMany({
    where: { groceryListId, lineKey: { in: transfers.map(({ lineKey }) => lineKey) } }, data: { checked: true },
  });
  await transaction.groceryList.update({ where: { id: groceryListId }, data: { revision: { increment: 1 } }, select: { id: true } });
  return transfers.length;
}

async function findSavedResult(userId: string, id: string): Promise<ReceiptSaveResult | null> {
  const record = await prisma.aiJob.findFirst({ where: { id, userId }, select: { resultJson: true } });
  return isReceiptSaveResult(record?.resultJson) ? record.resultJson : null;
}

/** Saves a reviewed receipt all at once or not at all. Sending the same scan again adds nothing twice. */
export async function saveReceipt(userId: string, input: ReceiptSaveInput): Promise<ReceiptSaveResult> {
  await assertContentAllowed(input.items.flatMap((item) => foodContent(item)));
  const id = saveRecordId(userId, input.scanId);
  let result: ReceiptSaveResult;
  try {
    result = await prisma.$transaction(async (transaction) => {
      const record = await transaction.aiJob.create({
        data: {
          id, userId, type: AiJobType.PANTRY_IMPORT, status: AiJobStatus.SUCCEEDED, sourceType: "receipt",
          progressMessage: "complete", completedAt: new Date(), expiresAt: new Date(Date.now() + SAVE_RECORD_TTL_MS),
        },
        select: { id: true },
      });
      const { pantryIds, added, updated } = await addToPantry(transaction, userId, input.items);
      const tickedOff = await tickOffGroceries(transaction, userId, input, pantryIds);
      const saved = { added, updated, tickedOff };
      // Counts only: what was bought is not kept here.
      await transaction.aiJob.update({ where: { id: record.id }, data: { resultJson: saved }, select: { id: true } });
      return saved;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    const earlier = error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)
      ? await findSavedResult(userId, id) : null;
    if (!earlier) {
      throw error;
    }
    return earlier;
  }
  await rememberCorrections(userId, input);
  return result;
}
