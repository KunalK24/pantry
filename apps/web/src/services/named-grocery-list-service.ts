import { randomUUID } from "node:crypto";

import { isManualGroceryItem, isOutdatedGroceryItem } from "@pantry/shared/grocery";

import { Prisma } from "@/generated/prisma/client";
import { assertContentAllowed, foodContent, type ContentField } from "@/lib/content-filter";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";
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
    where: { recipe: notHeld },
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

type GroceryItemText = { name: string; baseUnit: string; quantityOverride: string | null; unitOverride: string | null };
const groceryContent = (items: GroceryItemText[]): ContentField[] => items.flatMap(({ name, baseUnit, quantityOverride, unitOverride }) =>
  [...foodContent({ name, unit: baseUnit }), ...[quantityOverride, unitOverride].map((text) => ({ kind: "food" as const, text }))]);

const latestFirst = [{ updatedAt: "desc" }, { id: "asc" }] satisfies Prisma.GroceryListOrderByWithRelationInput[];

type SelectedGroceryList = Prisma.GroceryListGetPayload<{ select: typeof listSelect }>;

/** Purchases already moved to the pantry on this shopping trip. */
function transferredPurchases({ pantryTransfers, shoppingCycle }: Pick<SelectedGroceryList, "pantryTransfers" | "shoppingCycle">) {
  return new Set(pantryTransfers.filter((entry) => entry.shoppingCycle === shoppingCycle).map((entry) => entry.purchaseInstanceId));
}

function serializeGroceryList(list: SelectedGroceryList) {
  const { pantryTransfers, ...rest } = list;
  const transferred = transferredPurchases({ pantryTransfers, shoppingCycle: list.shoppingCycle });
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
    orderBy: latestFirst,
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
  await assertContentAllowed([{ kind: "food", text: name }]);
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

/** The list both apps open first: the one changed last. */
export async function getLatestGroceryList(userId: string) {
  const list = await prisma.groceryList.findFirst({
    where: { userId },
    orderBy: latestFirst,
    select: listSelect,
  });
  return list ? serializeGroceryList(list) : null;
}

export async function renameGroceryList(userId: string, id: string, name: string, expectedRevision: number) {
  await assertContentAllowed([{ kind: "food", text: name }]);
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

type ListRecipe = { recipeId: string; source: string; plannedServings?: number | null };

function hasSameRecipes(left: ListRecipe[], right: ListRecipe[]) {
  const keys = (recipes: ListRecipe[]) => recipes
    .map(({ recipeId, source, plannedServings }) => JSON.stringify([recipeId, source, plannedServings ?? null])).sort().join();
  return keys(left) === keys(right);
}

export async function saveGroceryList(
  userId: string,
  id: string,
  input: NamedGroceryListSaveInput,
) {
  try {
    const recipeIds = [...new Set(input.recipes.map(({ recipeId }) => recipeId))];
    const pantryItemIds = [
      ...new Set(input.items.flatMap(({ pantryItemId }) => pantryItemId ? [pantryItemId] : [])),
    ];
    // Read together before the transaction. A change to the list in between fails the revision check below.
    const [list, recipeCount, pantryItemCount, weeklyPlanCount] = await Promise.all([
      prisma.groceryList.findFirst({
        where: { userId, id },
        select: {
          id: true,
          shoppingCycle: true,
          pantryTransfers: { select: { shoppingCycle: true, purchaseInstanceId: true } },
          recipes: { select: { recipeId: true, source: true, plannedServings: true } },
          items: { select: {
            lineKey: true,
            name: true,
            baseQuantity: true,
            baseUnit: true,
            quantityOverride: true,
            unitOverride: true,
            pantryItemId: true,
            purchaseInstanceId: true,
          } },
        },
      }),
      recipeIds.length > 0 ? prisma.recipe.count({ where: { userId, id: { in: recipeIds } } }) : 0,
      pantryItemIds.length > 0 ? prisma.pantryItem.count({ where: { userId, id: { in: pantryItemIds } } }) : 0,
      input.importedWeeklyPlanId
        ? prisma.weeklyPlan.count({ where: { userId, id: input.importedWeeklyPlanId } }) : 0,
    ]);

    if (!list) {
      throw new NamedGroceryListNotFoundError();
    }
    if (recipeCount !== recipeIds.length || pantryItemCount !== pantryItemIds.length ||
      weeklyPlanCount !== (input.importedWeeklyPlanId ? 1 : 0)) {
      throw new NamedGroceryListReferenceError();
    }
    await assertContentAllowed(groceryContent(input.items), async () => groceryContent(list.items));

    return await prisma.$transaction(async (transaction) => {
      const changed = await transaction.groceryList.updateMany({
        where: { id, userId, revision: input.expectedRevision },
        data: { importedWeeklyPlanId: input.importedWeeklyPlanId, revision: { increment: 1 } },
      });
      if (changed.count !== 1) {
        throw new NamedGroceryListRevisionConflictError();
      }

      // Most saves change only items, so the recipes are left alone unless they changed.
      if (!hasSameRecipes(list.recipes, input.recipes)) {
        await transaction.groceryListRecipe.deleteMany({ where: { groceryListId: id } });
        if (input.recipes.length > 0) {
          await transaction.groceryListRecipe.createMany({
            data: input.recipes.map((recipe) => ({ groceryListId: id, ...recipe })),
          });
        }
      }
      await transaction.groceryItem.deleteMany({ where: { groceryListId: id } });
      if (input.items.length > 0) {
        const previous = new Map(list.items.map((item) => [item.lineKey, item]));
        const outdated = list.items.filter(isOutdatedGroceryItem);
        const transferred = transferredPurchases(list);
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
              // An undone removal brings its purchase back, so it is not added to the pantry twice.
              purchaseInstanceId: prior?.purchaseInstanceId ??
                (item.purchaseInstanceId && transferred.has(item.purchaseInstanceId) ? item.purchaseInstanceId : randomUUID()),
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
      // Only a failed tick needs to find out why.
      const list = await transaction.groceryList.findFirst({
        where: { userId, id: listId },
        select: { items: { where: { lineKey }, select: { id: true } } },
      });
      if (!list) {
        throw new NamedGroceryListNotFoundError();
      }
      throw list.items.length > 0 ? new NamedGroceryListRevisionConflictError() : new NamedGroceryListItemNotFoundError();
    }

    // Throwing here also undoes the revision change above.
    const updated = await transaction.groceryItem.updateMany({
      where: { groceryListId: listId, lineKey },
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
