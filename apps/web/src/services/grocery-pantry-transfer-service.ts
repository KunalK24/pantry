import { Prisma } from "@/generated/prisma/client";
import { assertContentAllowed } from "@/lib/content-filter";
import { combineCompatibleIngredientQuantities, isPositiveIngredientQuantity } from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { prisma } from "@/lib/prisma";
import type { GroceryShoppingCycleInput, GroceryTransferInput } from "@/schemas/named-grocery-list";
import { getGroceryList, NamedGroceryListNotFoundError, NamedGroceryListRevisionConflictError } from "@/services/named-grocery-list-service";
import { getPantryItemsByIds } from "@/services/pantry-item-service";

export class GroceryTransferInvalidError extends Error {}
export class GroceryTransferReferenceError extends Error {}
export class GroceryTransferCycleConflictError extends Error {}
export class GroceryTransferAlreadyDoneError extends Error {}

export async function startGroceryShoppingCycle(userId: string, listId: string, input: GroceryShoppingCycleInput) {
  await prisma.$transaction(async (transaction) => {
    const list = await transaction.groceryList.findFirst({ where: { id: listId, userId }, select: { id: true } });
    if (!list) {throw new NamedGroceryListNotFoundError();}
    const changed = await transaction.groceryList.updateMany({
      where: { id: listId, userId, revision: input.expectedRevision },
      data: { revision: { increment: 1 }, shoppingCycle: { increment: 1 } },
    });
    if (changed.count !== 1) {throw new NamedGroceryListRevisionConflictError();}
    await transaction.groceryItem.updateMany({ where: { groceryListId: listId }, data: { checked: false } });
  });
  return { list: await getGroceryList(userId, listId) };
}

export async function transferGroceryItemsToPantry(userId: string, listId: string, input: GroceryTransferInput) {
  // The names are already on the list, so only what is new here is checked.
  await assertContentAllowed(input.items.flatMap(({ unit, location }) => [unit, location].map((text) => ({ kind: "food" as const, text }))));
  const transferred = await prisma.$transaction(async (transaction) => {
    const instances = input.items.map((item) => item.purchaseInstanceId);
    const list = await transaction.groceryList.findFirst({
      where: { id: listId, userId },
      select: {
        revision: true,
        shoppingCycle: true,
        items: {
          where: { lineKey: { in: input.items.map((item) => item.lineKey) } },
          select: { lineKey: true, name: true, purchaseInstanceId: true, checked: true, dismissed: true },
        },
        pantryTransfers: {
          where: { shoppingCycle: input.shoppingCycle, purchaseInstanceId: { in: instances } },
          select: { id: true },
        },
      },
    });
    if (!list) {throw new NamedGroceryListNotFoundError();}
    if (list.shoppingCycle !== input.shoppingCycle) {throw new GroceryTransferCycleConflictError();}
    if (list.revision !== input.expectedRevision) {throw new NamedGroceryListRevisionConflictError();}

    const byKey = new Map(list.items.map((line) => [line.lineKey, line]));
    if (list.items.length !== input.items.length) {throw new GroceryTransferReferenceError();}
    if (list.pantryTransfers.length > 0) {throw new GroceryTransferAlreadyDoneError();}

    const targetIds = input.items.flatMap((item) => item.action === "merge" && item.pantryItemId ? [item.pantryItemId] : []);
    const targets = targetIds.length > 0
      ? await transaction.pantryItem.findMany({ where: { id: { in: targetIds }, userId } }) : [];
    const targetById = new Map(targets.map((target) => [target.id, target]));

    const mergedQuantities = new Map<string, string>();
    const newItems: Prisma.PantryItemCreateManyInput[] = [];
    const mergedIds = new Map<string, string>();
    for (const item of input.items) {
      const line = byKey.get(item.lineKey);
      if (!line || line.purchaseInstanceId !== item.purchaseInstanceId || !line.checked || line.dismissed) {
        throw new GroceryTransferReferenceError();
      }
      if (!isPositiveIngredientQuantity(item.quantity)) {throw new GroceryTransferInvalidError("Invalid quantity");}
      if (item.action === "merge") {
        const target = targetById.get(item.pantryItemId ?? "");
        if (!target) {throw new GroceryTransferReferenceError();}
        const sourceName = identifyIngredient(line.name, item.unit).normalizedName;
        const targetName = identifyIngredient(target.name, target.unit).normalizedName;
        const targetExpiry = target.expiresOn?.toISOString().slice(0, 10) ?? null;
        if (sourceName !== targetName || target.location !== item.location || targetExpiry !== item.expiresOn ||
          target.packageQuantity || target.packageUnit) {
          throw new GroceryTransferInvalidError("Pantry item is not a compatible lot");
        }
        // Two lines can go into one pantry item, so each adds to what the last one made.
        const combined = combineCompatibleIngredientQuantities(
          mergedQuantities.get(target.id) ?? target.quantity, target.unit, item.quantity, item.unit,
        );
        if (!combined) {throw new GroceryTransferInvalidError("Pantry quantities cannot be combined");}
        mergedQuantities.set(target.id, combined);
        mergedIds.set(item.lineKey, target.id);
      } else {
        const parsed = parseIngredientDetails(line.name, { quantity: item.quantity, unit: item.unit });
        newItems.push({
          userId,
          name: titleCaseIngredientName(line.name),
          normalizedName: parsed.normalizedName,
          quantity: item.quantity,
          unit: item.unit || null,
          brand: parsed.brand,
          modifiers: parsed.modifiers,
          packageQuantity: parsed.packageQuantity,
          packageUnit: parsed.packageUnit,
          location: item.location,
          expiresOn: item.expiresOn ? new Date(`${item.expiresOn}T00:00:00.000Z`) : null,
        });
      }
    }

    for (const [id, quantity] of mergedQuantities) {
      await transaction.pantryItem.update({ where: { id }, data: { quantity }, select: { id: true } });
    }
    // The new rows come back in the order they were given.
    const created = newItems.length > 0
      ? await transaction.pantryItem.createManyAndReturn({ data: newItems, select: { id: true } }) : [];
    const createdIds = created.map(({ id }) => id).values();
    const results = input.items.map(({ lineKey, purchaseInstanceId }) => {
      const pantryItemId = mergedIds.get(lineKey) ?? createdIds.next().value;
      if (!pantryItemId) {throw new Error("A pantry item was not created");}
      return { lineKey, purchaseInstanceId, pantryItemId };
    });
    await transaction.groceryPantryTransfer.createMany({
      data: input.items.map(({ quantity, unit }, index) => ({
        ...results[index], groceryListId: listId, shoppingCycle: input.shoppingCycle, quantity, unit,
      })),
    });

    const changed = await transaction.groceryList.updateMany({
      where: { id: listId, userId, revision: input.expectedRevision, shoppingCycle: input.shoppingCycle },
      data: { revision: { increment: 1 } },
    });
    if (changed.count !== 1) {throw new NamedGroceryListRevisionConflictError();}
    return results;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  // Full pantry items, so clients can check them like any other pantry response.
  const [list, pantryItems] = await Promise.all([
    getGroceryList(userId, listId),
    getPantryItemsByIds(userId, [...new Set(transferred.map((entry) => entry.pantryItemId))]),
  ]);
  return { list, pantryItems, transferred };
}

