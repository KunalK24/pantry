import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  findList: vi.fn(),
  findItem: vi.fn(),
  updateList: vi.fn(),
  updateItem: vi.fn(),
  findSavedList: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: mocks.transaction },
}));

import {
  NamedGroceryListItemNotFoundError,
  NamedGroceryListNotFoundError,
  NamedGroceryListRevisionConflictError,
  setGroceryItemChecked,
} from "@/services/named-grocery-list-service";

const listId = "cm42345678901234567890123";
const lineKey = "ingredient:rice";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (operation) => operation({
    groceryList: { findFirst: mocks.findList, updateMany: mocks.updateList, findUniqueOrThrow: mocks.findSavedList },
    groceryItem: { findFirst: mocks.findItem, updateMany: mocks.updateItem },
  }));
  mocks.findList.mockResolvedValue({ id: listId });
  mocks.findItem.mockResolvedValue({ id: "item-1" });
  mocks.updateList.mockResolvedValue({ count: 1 });
  mocks.updateItem.mockResolvedValue({ count: 1 });
});

describe("setGroceryItemChecked", () => {
  it("updates only purchase state and advances the expected revision", async () => {
    await expect(setGroceryItemChecked("user-1", listId, lineKey, {
      checked: true,
      expectedRevision: 3,
    })).resolves.toEqual({ lineKey, checked: true, revision: 4 });
    expect(mocks.findList).toHaveBeenCalledWith({
      where: { userId: "user-1", id: listId }, select: { id: true },
    });
    expect(mocks.findItem).toHaveBeenCalledWith({
      where: { groceryListId: listId, lineKey }, select: { id: true },
    });
    expect(mocks.updateList).toHaveBeenCalledWith({
      where: { id: listId, userId: "user-1", revision: 3 },
      data: { revision: { increment: 1 } },
    });
    expect(mocks.updateItem).toHaveBeenCalledWith({
      where: { id: "item-1", groceryListId: listId }, data: { checked: true },
    });
  });

  it("applies a tick without a revision on top of another device's changes", async () => {
    mocks.findSavedList.mockResolvedValue({
      id: listId, name: "Shop", revision: 9, shoppingCycle: 1, importedWeeklyPlanId: null,
      updatedAt: new Date("2026-12-01T00:00:00.000Z"), recipes: [], pantryTransfers: [],
      items: [
        { lineKey, purchaseInstanceId: "p1", name: "rice", baseQuantity: "1", baseUnit: "kg",
          quantityOverride: null, unitOverride: null, checked: true, dismissed: false, pantryItemId: null },
        { lineKey: "ingredient:milk", purchaseInstanceId: "p2", name: "milk", baseQuantity: "1", baseUnit: "l",
          quantityOverride: null, unitOverride: null, checked: true, dismissed: false, pantryItemId: null },
      ],
    });

    const result = await setGroceryItemChecked("user-1", listId, lineKey, { checked: true });

    expect(mocks.updateList).toHaveBeenCalledWith({
      where: { id: listId, userId: "user-1" },
      data: { revision: { increment: 1 } },
    });
    expect(mocks.updateItem).toHaveBeenCalledWith({
      where: { id: "item-1", groceryListId: listId }, data: { checked: true },
    });
    expect(result).toMatchObject({ lineKey, checked: true, revision: 9 });
    expect(result.list?.items.map((item) => [item.name, item.checked])).toEqual([["Rice", true], ["Milk", true]]);
  });

  it("does not touch another user's list", async () => {
    mocks.findList.mockResolvedValue(null);
    await expect(setGroceryItemChecked("user-2", listId, lineKey, {
      checked: true, expectedRevision: 0,
    })).rejects.toBeInstanceOf(NamedGroceryListNotFoundError);
    expect(mocks.findItem).not.toHaveBeenCalled();
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("rejects a line not saved on this list", async () => {
    mocks.findItem.mockResolvedValue(null);
    await expect(setGroceryItemChecked("user-1", listId, "custom:unsaved", {
      checked: true, expectedRevision: 0,
    })).rejects.toBeInstanceOf(NamedGroceryListItemNotFoundError);
    expect(mocks.updateList).not.toHaveBeenCalled();
  });

  it("rejects stale revisions without changing the item", async () => {
    mocks.updateList.mockResolvedValue({ count: 0 });
    await expect(setGroceryItemChecked("user-1", listId, lineKey, {
      checked: true, expectedRevision: 0,
    })).rejects.toBeInstanceOf(NamedGroceryListRevisionConflictError);
    expect(mocks.updateItem).not.toHaveBeenCalled();
  });

  it("fails the transaction when the item was replaced concurrently", async () => {
    mocks.updateItem.mockResolvedValue({ count: 0 });
    await expect(setGroceryItemChecked("user-1", listId, lineKey, {
      checked: true, expectedRevision: 0,
    })).rejects.toBeInstanceOf(NamedGroceryListItemNotFoundError);
  });
});
