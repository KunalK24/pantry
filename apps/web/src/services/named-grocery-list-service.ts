import { randomUUID } from "node:crypto";

import { isManualGroceryItem, isOutdatedGroceryItem } from "@pantry/shared/grocery";

import { Prisma } from "@/generated/prisma/client";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { prisma } from "@/lib/prisma";
import { storeAmount } from "@/lib/store-amount";
import type { NamedGroceryListSaveInput } from "@/schemas/grocery-list";
import type { GroceryItemCheckedInput } from "@/schemas/named-grocery-list";

const listSelect = {
  id: true,
  name: true,
  revision: true,
  shoppingCycle: true,
  importedWeeklyPlanId: true,
  updatedAt: true,
  recipes: {
    orderBy: [{ source: "asc" }, { recipeId: "asc" }, { id: "asc" }],
    select: { recipeId: true, source: true, plannedServings: true },
  },
  items: {
    orderBy: { lineKey: "asc" },
    select: {
      lineKey: true,
      purchaseInstanceId: true,
      name: true,
      baseQuantity: true,
      baseUnit: true,
      quantityOverride: true,
      unitOverride: true,
      checked: true,
      dismissed: true,
      pantryItemId: true,
    },
  },
  pantryTransfers: {
    select: { shoppingCycle: true, purchaseInstanceId: true },
  },
} satisfies Prisma.GroceryListSelect;

type SelectedGroceryList = Prisma.GroceryListGetPayload<{ select: typeof listSelect }>;

function serializeGroceryList(list: SelectedGroceryList) {
  const { pantryTransfers, ...rest } = list;
  const transferred = new Set(pantryTransfers
    .filter((entry) => entry.shoppingCycle === list.shoppingCycle)
    .map((entry) => entry.purchaseInstanceId));
  return {
    ...rest,
    items: list.items.map((item) => {
      const store = storeAmount(item);
      return {
        ...item,
        transferred: transferred.has(item.purchaseInstanceId),
        name: titleCaseIngredientName(item.name),
        baseQuantity: formatIngredientQuantity(item.baseQuantity) ?? "",
        quantityOverride: formatIngredientQuantity(item.quantityOverride),
        ...(store ? { store } : {}),
      };
    }),
  };
}

export class NamedGroceryListNotFoundError extends Error {
  constructor() {
    super("Grocery list not found");
  }
}

export class NamedGroceryListReferenceError extends Error {
  constructor() {
    super("Grocery list references an unknown record");
  }
}

export class NamedGroceryListItemNotFoundError extends Error {
  constructor() {
    super("Grocery item not found");
  }
}

export class NamedGroceryListRevisionConflictError extends Error {
  constructor() {
    super("Grocery list changed since it was loaded");
    this.name = "NamedGroceryListRevisionConflictError";
  }
}

export async function listGroceryLists(userId: string) {
  const lists = await prisma.groceryList.findMany({
    where: { userId },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      updatedAt: true,
      _count: { select: { items: true } },
    },
  });

  return lists.map(({ _count, ...list }) => ({
    ...list,
    itemCount: _count.items,
  }));
}

export async function createGroceryList(userId: string, name: string) {
  const list = await prisma.groceryList.create({
    data: { userId, key: `list:${randomUUID()}`, name },
    select: listSelect,
  });
  return serializeGroceryList(list);
}

export async function getGroceryList(userId: string, id: string) {
  const list = await prisma.groceryList.findFirst({
    where: { userId, id },
    select: listSelect,
  });
  return list ? serializeGroceryList(list) : null;
}

export async function renameGroceryList(userId: string, id: string, name: string, expectedRevision: number) {
  const changed = await prisma.groceryList.updateMany({
    where: { userId, id, revision: expectedRevision },
    data: { name, revision: { increment: 1 } },
  });

  if (changed.count === 0) {
    const exists = await prisma.groceryList.findFirst({ where: { userId, id }, select: { id: true } });
    if (!exists) {
      throw new NamedGroceryListNotFoundError();
    }
    throw new NamedGroceryListRevisionConflictError();
  }

  return serializeGroceryList(await prisma.groceryList.findUniqueOrThrow({ where: { id }, select: listSelect }));
}

export async function deleteGroceryList(userId: string, id: string) {
  const deleted = await prisma.groceryList.deleteMany({ where: { userId, id } });

  if (deleted.count === 0) {
    throw new NamedGroceryListNotFoundError();
  }
}

export async function saveGroceryList(
  userId: string,
  id: string,
  input: NamedGroceryListSaveInput,
) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const list = await transaction.groceryList.findFirst({
        where: { userId, id },
        select: { id: true, items: { select: {
          lineKey: true,
          name: true,
          baseQuantity: true,
          baseUnit: true,
          pantryItemId: true,
          purchaseInstanceId: true,
        } } },
      });

      if (!list) {
        throw new NamedGroceryListNotFoundError();
      }

      const recipeIds = [...new Set(input.recipes.map(({ recipeId }) => recipeId))];
      const pantryItemIds = [
        ...new Set(input.items.flatMap(({ pantryItemId }) => pantryItemId ? [pantryItemId] : [])),
      ];

      if (recipeIds.length > 0) {
        const count = await transaction.recipe.count({
          where: { userId, id: { in: recipeIds } },
        });
        if (count !== recipeIds.length) {
          throw new NamedGroceryListReferenceError();
        }
      }

      if (pantryItemIds.length > 0) {
        const count = await transaction.pantryItem.count({
          where: { userId, id: { in: pantryItemIds } },
        });
        if (count !== pantryItemIds.length) {
          throw new NamedGroceryListReferenceError();
        }
      }

      if (input.importedWeeklyPlanId) {
        const count = await transaction.weeklyPlan.count({
          where: { userId, id: input.importedWeeklyPlanId },
        });
        if (count !== 1) {
          throw new NamedGroceryListReferenceError();
        }
      }

      const changed = await transaction.groceryList.updateMany({
        where: { id, userId, revision: input.expectedRevision },
        data: { importedWeeklyPlanId: input.importedWeeklyPlanId, revision: { increment: 1 } },
      });
      if (changed.count !== 1) {
        throw new NamedGroceryListRevisionConflictError();
      }
      await transaction.groceryListRecipe.deleteMany({ where: { groceryListId: id } });
      await transaction.groceryItem.deleteMany({ where: { groceryListId: id } });

      if (input.recipes.length > 0) {
        await transaction.groceryListRecipe.createMany({
          data: input.recipes.map((recipe) => ({ groceryListId: id, ...recipe })),
        });
      }
      if (input.items.length > 0) {
        const previous = new Map(list.items.map((item) => [item.lineKey, item]));
        const outdated = list.items.filter(isOutdatedGroceryItem);
        await transaction.groceryItem.createMany({
          data: input.items.map((item) => {
            // A row saved under its old key is still the same purchase, unless several became one.
            const renamed = previous.has(item.lineKey) || isManualGroceryItem(item) ? [] : outdated.filter((old) =>
              identifyIngredient(old.name, old.baseUnit).normalizedName === identifyIngredient(item.name, item.baseUnit).normalizedName);
            const prior = previous.get(item.lineKey) ?? (renamed.length === 1 ? renamed[0] : undefined);
            return {
              groceryListId: id,
              ...item,
              // Pantry recalculation may change a line's base amount after transfer.
              // The same line remains part of this shopping cycle until removed or a new trip starts.
              purchaseInstanceId: prior?.purchaseInstanceId ?? randomUUID(),
            };
          }),
        });
      }

      return serializeGroceryList(await transaction.groceryList.findUniqueOrThrow({ where: { id }, select: listSelect }));
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new NamedGroceryListReferenceError();
    }
    throw error;
  }
}

export async function setGroceryItemChecked(
  userId: string,
  listId: string,
  lineKey: string,
  input: GroceryItemCheckedInput,
) {
  return prisma.$transaction(async (transaction) => {
    const list = await transaction.groceryList.findFirst({
      where: { userId, id: listId },
      select: { id: true },
    });
    if (!list) {
      throw new NamedGroceryListNotFoundError();
    }

    const item = await transaction.groceryItem.findFirst({
      where: { groceryListId: listId, lineKey },
      select: { id: true },
    });
    if (!item) {
      throw new NamedGroceryListItemNotFoundError();
    }

    // Ticks on different items don't conflict, so without an expected revision the tick
    // is applied to the latest list and that list is returned for the caller to adopt.
    const changed = await transaction.groceryList.updateMany({
      where: {
        id: listId,
        userId,
        ...(input.expectedRevision === undefined ? {} : { revision: input.expectedRevision }),
      },
      data: { revision: { increment: 1 } },
    });
    if (changed.count !== 1) {
      throw new NamedGroceryListRevisionConflictError();
    }

    const updated = await transaction.groceryItem.updateMany({
      where: { id: item.id, groceryListId: listId },
      data: { checked: input.checked },
    });
    if (updated.count !== 1) {
      throw new NamedGroceryListItemNotFoundError();
    }

    if (input.expectedRevision !== undefined) {
      return {
        lineKey,
        checked: input.checked,
        revision: input.expectedRevision + 1,
      };
    }
    const latest = serializeGroceryList(await transaction.groceryList.findUniqueOrThrow({
      where: { id: listId },
      select: listSelect,
    }));
    return { lineKey, checked: input.checked, revision: latest.revision, list: latest };
  });
}
