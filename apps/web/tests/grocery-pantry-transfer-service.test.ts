import { isPantryItem } from "@pantry/shared/pantry";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), list: vi.fn(),
  createdPantry: vi.fn(), updatedPantry: vi.fn(), targets: vi.fn(),
  createdTransfers: vi.fn(), updatedList: vi.fn(), updatedItems: vi.fn(),
  pantryItems: vi.fn(), getList: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: mocks.transaction,
  pantryItem: { findMany: mocks.pantryItems },
} }));
vi.mock("@/services/named-grocery-list-service", () => ({
  getGroceryList: mocks.getList,
  NamedGroceryListNotFoundError: class extends Error {},
  NamedGroceryListRevisionConflictError: class extends Error {},
}));

import {
  GroceryTransferAlreadyDoneError,
  GroceryTransferInvalidError,
  transferGroceryItemsToPantry,
} from "@/services/grocery-pantry-transfer-service";

const listId = "cm42345678901234567890123";
const instance = "27fd8a2d-6083-4d2c-87b1-1c6c534d04ef";
const item = {
  lineKey: "custom:carrots", purchaseInstanceId: instance, quantity: "2", unit: "kg",
  location: "Fridge" as const, expiresOn: null, action: "create" as const,
};
const input = { expectedRevision: 3, shoppingCycle: 1, items: [item] };

const line = { ...item, name: "Carrots", checked: true, dismissed: false };
const savedList = { revision: 3, shoppingCycle: 1, items: [line], pantryTransfers: [] as { id: string }[] };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (callback) => callback({
    groceryList: { findFirst: mocks.list, updateMany: mocks.updatedList },
    groceryItem: { updateMany: mocks.updatedItems },
    groceryPantryTransfer: { createMany: mocks.createdTransfers },
    pantryItem: { findMany: mocks.targets, createManyAndReturn: mocks.createdPantry, update: mocks.updatedPantry },
  }));
  mocks.list.mockResolvedValue(savedList);
  mocks.createdPantry.mockResolvedValue([{ id: "pantry-new" }]);
  mocks.updatedList.mockResolvedValue({ count: 1 });
  mocks.pantryItems.mockResolvedValue([]);
  mocks.getList.mockResolvedValue({ id: listId, revision: 4 });
});

const existingCarrots = {
  id: "pantry-existing", name: "Carrots", quantity: "500", unit: "g",
  location: "Fridge", expiresOn: null, packageQuantity: null, packageUnit: null,
};

describe("grocery to pantry transfer", () => {
  it("atomically creates a reviewed pantry item and a durable transfer record", async () => {
    const result = await transferGroceryItemsToPantry("user-1", listId, input);
    expect(result.transferred).toEqual([{ lineKey: item.lineKey, purchaseInstanceId: instance, pantryItemId: "pantry-new" }]);
    expect(mocks.createdPantry).toHaveBeenCalledWith(expect.objectContaining({ data: [expect.objectContaining({
      userId: "user-1", quantity: "2", unit: "kg", location: "Fridge",
    })] }));
    expect(mocks.createdTransfers).toHaveBeenCalledWith({ data: [{
      groceryListId: listId, shoppingCycle: 1, purchaseInstanceId: instance, lineKey: item.lineKey,
      pantryItemId: "pantry-new", quantity: "2", unit: "kg",
    }] });
    expect(mocks.updatedList).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ revision: 3, shoppingCycle: 1 }),
    }));
  });

  it("returns the added pantry items in the same shape as the pantry list", async () => {
    mocks.pantryItems.mockResolvedValue([{
      id: "pantry-new", name: "carrots", normalizedName: "carrots", quantity: "2", unit: "kg", brand: null,
      modifiers: [], packageQuantity: null, packageUnit: null, location: "Fridge",
      expiresOn: new Date("2026-12-24T00:00:00Z"), createdAt: new Date(), updatedAt: new Date(),
    }]);
    const result = await transferGroceryItemsToPantry("user-1", listId, input);
    expect(mocks.pantryItems).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "user-1", id: { in: ["pantry-new"] } } }));
    expect(result.pantryItems).toMatchObject([{ id: "pantry-new", name: "Carrots", expiresOn: "2026-12-24" }]);
    // Check what the client receives: JSON, with dates as strings.
    const sent: unknown[] = JSON.parse(JSON.stringify(result.pantryItems));
    expect(sent.every(isPantryItem)).toBe(true);
  });

  it("rejects a repeated transfer before making a pantry write", async () => {
    mocks.list.mockResolvedValue({ ...savedList, pantryTransfers: [{ id: "transfer-1" }] });
    await expect(transferGroceryItemsToPantry("user-1", listId, input))
      .rejects.toBeInstanceOf(GroceryTransferAlreadyDoneError);
    expect(mocks.createdPantry).not.toHaveBeenCalled();
  });

  it("rejects unparseable quantities before making a pantry write", async () => {
    await expect(transferGroceryItemsToPantry("user-1", listId, {
      ...input, items: [{ ...item, quantity: "a lot" }],
    })).rejects.toBeInstanceOf(GroceryTransferInvalidError);
    expect(mocks.createdPantry).not.toHaveBeenCalled();
  });

  it("merges compatible units into the selected matching pantry lot", async () => {
    mocks.targets.mockResolvedValue([existingCarrots]);
    const result = await transferGroceryItemsToPantry("user-1", listId, {
      ...input, items: [{ ...item, quantity: "1", action: "merge", pantryItemId: "pantry-existing" }],
    });
    expect(mocks.updatedPantry).toHaveBeenCalledWith({
      where: { id: "pantry-existing" }, data: { quantity: "1500" }, select: { id: true },
    });
    expect(mocks.createdPantry).not.toHaveBeenCalled();
    expect(result.transferred[0].pantryItemId).toBe("pantry-existing");
  });

  it("adds up lines merged into one pantry item and matches new items to their own lines", async () => {
    const lines = ["a", "b", "c", "d"].map((key) => ({ ...line, lineKey: `custom:${key}`, purchaseInstanceId: `instance-${key}` }));
    mocks.list.mockResolvedValue({ ...savedList, items: lines });
    mocks.targets.mockResolvedValue([existingCarrots]);
    mocks.createdPantry.mockResolvedValue([{ id: "new-a" }, { id: "new-c" }]);
    const merge = { action: "merge" as const, pantryItemId: "pantry-existing", quantity: "1" };
    const lineInput = (index: number) => ({ ...item, lineKey: lines[index].lineKey, purchaseInstanceId: lines[index].purchaseInstanceId });

    const result = await transferGroceryItemsToPantry("user-1", listId, { ...input, items: [
      lineInput(0), { ...lineInput(1), ...merge }, lineInput(2), { ...lineInput(3), ...merge },
    ] });

    expect(mocks.updatedPantry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ data: { quantity: "2500" } }));
    expect(result.transferred.map(({ pantryItemId }) => pantryItemId)).toEqual(["new-a", "pantry-existing", "new-c", "pantry-existing"]);
  });
});
