import { isPantryItem } from "@pantry/shared/pantry";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), list: vi.fn(), lines: vi.fn(), transferredCount: vi.fn(),
  createdPantry: vi.fn(), updatedPantry: vi.fn(), target: vi.fn(),
  createdTransfer: vi.fn(), updatedList: vi.fn(), updatedItems: vi.fn(),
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

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (callback) => callback({
    groceryList: { findFirst: mocks.list, updateMany: mocks.updatedList },
    groceryItem: { findMany: mocks.lines, updateMany: mocks.updatedItems },
    groceryPantryTransfer: { count: mocks.transferredCount, create: mocks.createdTransfer },
    pantryItem: { findFirst: mocks.target, create: mocks.createdPantry, update: mocks.updatedPantry },
  }));
  mocks.list.mockResolvedValue({ id: listId, revision: 3, shoppingCycle: 1 });
  mocks.lines.mockResolvedValue([{ ...item, name: "Carrots", checked: true, dismissed: false }]);
  mocks.transferredCount.mockResolvedValue(0);
  mocks.createdPantry.mockResolvedValue({ id: "pantry-new" });
  mocks.updatedList.mockResolvedValue({ count: 1 });
  mocks.pantryItems.mockResolvedValue([]);
  mocks.getList.mockResolvedValue({ id: listId, revision: 4 });
});

describe("grocery to pantry transfer", () => {
  it("atomically creates a reviewed pantry item and a durable transfer record", async () => {
    const result = await transferGroceryItemsToPantry("user-1", listId, input);
    expect(result.transferred).toEqual([{ lineKey: item.lineKey, purchaseInstanceId: instance, pantryItemId: "pantry-new" }]);
    expect(mocks.createdPantry).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      userId: "user-1", quantity: "2", unit: "kg", location: "Fridge",
    }) }));
    expect(mocks.createdTransfer).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      groceryListId: listId, shoppingCycle: 1, purchaseInstanceId: instance,
    }) }));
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
    mocks.transferredCount.mockResolvedValue(1);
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
    mocks.target.mockResolvedValue({
      id: "pantry-existing", name: "Carrots", quantity: "500", unit: "g",
      location: "Fridge", expiresOn: null, packageQuantity: null, packageUnit: null,
    });
    const result = await transferGroceryItemsToPantry("user-1", listId, {
      ...input, items: [{ ...item, quantity: "1", action: "merge", pantryItemId: "pantry-existing" }],
    });
    expect(mocks.updatedPantry).toHaveBeenCalledWith({
      where: { id: "pantry-existing" }, data: { quantity: "1500" },
    });
    expect(mocks.createdPantry).not.toHaveBeenCalled();
    expect(result.transferred[0].pantryItemId).toBe("pantry-existing");
  });
});
