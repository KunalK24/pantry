import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { combineCompatibleIngredientQuantities, isPositiveIngredientQuantity } from "@/lib/grocery-list";
import { normalizeGroceryIngredientName, parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { prisma } from "@/lib/prisma";
import type { GroceryShoppingCycleInput, GroceryTransferInput } from "@/schemas/named-grocery-list";
import { getGroceryList, NamedGroceryListNotFoundError, NamedGroceryListRevisionConflictError } from "@/services/named-grocery-list-service";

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
  const transferred = await prisma.$transaction(async (transaction) => {
    const list = await transaction.groceryList.findFirst({
      where: { id: listId, userId },
      select: { id: true, revision: true, shoppingCycle: true },
    });
    if (!list) {throw new NamedGroceryListNotFoundError();}
    if (list.shoppingCycle !== input.shoppingCycle) {throw new GroceryTransferCycleConflictError();}
    if (list.revision !== input.expectedRevision) {throw new NamedGroceryListRevisionConflictError();}

    const lines = await transaction.groceryItem.findMany({
      where: { groceryListId: listId, lineKey: { in: input.items.map((item) => item.lineKey) } },
    });
    const byKey = new Map(lines.map((line) => [line.lineKey, line]));
    if (lines.length !== input.items.length) {throw new GroceryTransferReferenceError();}
    const instances = input.items.map((item) => item.purchaseInstanceId);
    const already = await transaction.groceryPantryTransfer.count({
      where: { groceryListId: listId, shoppingCycle: input.shoppingCycle, purchaseInstanceId: { in: instances } },
    });
    if (already > 0) {throw new GroceryTransferAlreadyDoneError();}

    const results: Array<{ lineKey: string; purchaseInstanceId: string; pantryItemId: string }> = [];
    for (const item of input.items) {
      const line = byKey.get(item.lineKey);
      if (!line || line.purchaseInstanceId !== item.purchaseInstanceId || !line.checked || line.dismissed) {
        throw new GroceryTransferReferenceError();
      }
      if (!isPositiveIngredientQuantity(item.quantity)) {throw new GroceryTransferInvalidError("Invalid quantity");}
      let pantryItemId: string;
      if (item.action === "merge") {
        const target = await transaction.pantryItem.findFirst({
          where: { id: item.pantryItemId, userId },
        });
        if (!target) {throw new GroceryTransferReferenceError();}
        const sourceName = normalizeGroceryIngredientName(line.name, item.unit).normalizedName;
        const targetName = normalizeGroceryIngredientName(target.name, target.unit).normalizedName;
        const targetExpiry = target.expiresOn?.toISOString().slice(0, 10) ?? null;
        if (sourceName !== targetName || target.location !== item.location || targetExpiry !== item.expiresOn ||
          target.packageQuantity || target.packageUnit) {
          throw new GroceryTransferInvalidError("Pantry item is not a compatible lot");
        }
        const combined = combineCompatibleIngredientQuantities(target.quantity, target.unit, item.quantity, item.unit);
        if (!combined) {throw new GroceryTransferInvalidError("Pantry quantities cannot be combined");}
        await transaction.pantryItem.update({ where: { id: target.id }, data: { quantity: combined } });
        pantryItemId = target.id;
      } else {
        const parsed = parseIngredientDetails(line.name, { quantity: item.quantity, unit: item.unit });
        const created = await transaction.pantryItem.create({
          data: {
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
          },
          select: { id: true },
        });
        pantryItemId = created.id;
      }
      await transaction.groceryPantryTransfer.create({
        data: {
          id: randomUUID(), groceryListId: listId, shoppingCycle: input.shoppingCycle,
          purchaseInstanceId: item.purchaseInstanceId, lineKey: item.lineKey,
          pantryItemId, quantity: item.quantity, unit: item.unit,
        },
      });
      results.push({ lineKey: item.lineKey, purchaseInstanceId: item.purchaseInstanceId, pantryItemId });
    }

    const changed = await transaction.groceryList.updateMany({
      where: { id: listId, userId, revision: input.expectedRevision, shoppingCycle: input.shoppingCycle },
      data: { revision: { increment: 1 } },
    });
    if (changed.count !== 1) {throw new NamedGroceryListRevisionConflictError();}
    return results;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  const pantryItems = await prisma.pantryItem.findMany({
    where: { userId, id: { in: transferred.map((entry) => entry.pantryItemId) } },
    select: { id: true, name: true, quantity: true, unit: true, location: true, expiresOn: true },
  });
  return {
    list: await getGroceryList(userId, listId),
    pantryItems: pantryItems.map((item) => ({ ...item, expiresOn: item.expiresOn?.toISOString().slice(0, 10) ?? null })),
    transferred,
  };
}

