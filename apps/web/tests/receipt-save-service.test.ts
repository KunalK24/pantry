import { beforeEach, describe, expect, it, vi } from "vitest";

const { client, transaction, remember } = vi.hoisted(() => {
  const client = {
    pantryItem: { findMany: vi.fn(), update: vi.fn(), createManyAndReturn: vi.fn() },
    groceryList: { findFirst: vi.fn(), update: vi.fn() },
    groceryItem: { updateMany: vi.fn() },
    groceryPantryTransfer: { createMany: vi.fn() },
    aiJob: { create: vi.fn(), update: vi.fn(), findFirst: vi.fn() },
  };
  return { client, transaction: vi.fn(), remember: vi.fn() };
});
vi.mock("@/lib/prisma", () => ({ prisma: { ...client, $transaction: transaction } }));
vi.mock("@/services/receipt-scan-service", () => ({ rememberCorrections: remember }));

import { Prisma } from "@/generated/prisma/client";
import { receiptSaveInputSchema } from "@/schemas/receipt";
import { groceryFit, matchReceiptRows, saveReceipt } from "@/services/receipt-save-service";

const scanId = "11111111-1111-4111-8111-111111111111";
const bought = "22222222-2222-4222-8222-222222222222";
const item = (rowId: number, change: Record<string, unknown> = {}) => ({
  rowId, name: "Rice", quantity: "1", unit: "bag", packageQuantity: null, packageUnit: null, location: "Pantry", expiresOn: null, ...change,
});
const input = (change: Record<string, unknown> = {}) =>
  receiptSaveInputSchema.parse({ scanId, store: "Test", items: [item(0)], corrections: [], ...change });
const stock = (id: string, change: Record<string, unknown> = {}) => ({
  id, name: "rice", quantity: "2", unit: "bag", packageQuantity: null, packageUnit: null, location: "Pantry", expiresOn: null, ...change,
});

beforeEach(() => {
  vi.resetAllMocks();
  transaction.mockImplementation((work) => work(client));
  client.aiJob.create.mockResolvedValue({ id: "record" });
  client.pantryItem.findMany.mockResolvedValue([]);
  client.pantryItem.createManyAndReturn.mockImplementation(({ data }) => data.map((_: unknown, index: number) => ({ id: `new-${index}` })));
  client.groceryList.findFirst.mockResolvedValue(null);
});

describe("groceryFit", () => {
  it.each([
    ["milk", "Whole Milk"], ["chicken breast", "Boneless Skinless Chicken Breast"], ["avocado", "Hass Avocados"], ["spinach", "Organic Baby Spinach"],
  ])("ticks off %s for %s", (listed, bought) => expect(groceryFit(listed, bought)).toBeGreaterThan(0));

  it.each([
    ["milk", "Almond Milk"], ["onion", "Green Onions"], ["beef", "Ground Beef"], ["chicken breast", "Chicken Thighs"], ["tomato", "Tomato Sauce"],
    ["milk", "Coconut Milk"], ["pepper", "Red Pepper"],
  ])("does not tick off %s for %s", (listed, bought) => expect(groceryFit(listed, bought)).toBe(0));
});

describe("matchReceiptRows", () => {
  const rows = (...names: string[]) => names.map((name, id) => ({ id, name, quantity: "1", unit: "bag", packageQuantity: null, packageUnit: null, location: null }));

  it("suggests adding shelf food to the same item, and starts food that goes off as a new one", async () => {
    client.pantryItem.findMany.mockResolvedValue([stock("rice"), stock("spinach", { name: "spinach" }), stock("big", { packageQuantity: "5", packageUnit: "lb" })]);
    const result = await matchReceiptRows("user-1", { rows: rows("Rice", "Spinach") });
    expect(result.rows).toMatchObject([
      { suggestedId: "rice", pantry: [{ id: "rice", quantity: "2" }] }, { suggestedId: null, pantry: [{ id: "spinach" }] },
    ]);
    expect(client.pantryItem.findMany.mock.calls[0][0].where).toEqual({ userId: "user-1" });
  });

  it("matches each grocery item once and skips those already in the pantry", async () => {
    client.groceryList.findFirst.mockResolvedValue({
      id: "l1", name: "Weekly", shoppingCycle: 2,
      items: [{ lineKey: "a", name: "milk", purchaseInstanceId: "i1" }, { lineKey: "b", name: "rice", purchaseInstanceId: "i2" }],
      pantryTransfers: [{ shoppingCycle: 2, purchaseInstanceId: "i2" }, { shoppingCycle: 1, purchaseInstanceId: "i1" }],
    });
    const { list } = await matchReceiptRows("user-1", { groceryListId: "l1", rows: rows("Whole Milk", "Milk", "Rice") });
    expect(list?.items).toEqual([{ rowId: 1, lineKey: "a", purchaseInstanceId: "i1", name: "Milk" }]);
    expect(client.groceryList.findFirst.mock.calls[0][0].where).toEqual({ userId: "user-1", id: "l1" });
  });
});

describe("saveReceipt", () => {
  it("tops up an item, adds the rest and ticks off the list together", async () => {
    client.pantryItem.findMany.mockResolvedValue([stock("cstock0001")]);
    client.groceryList.findFirst.mockResolvedValue({ shoppingCycle: 3, items: [{ lineKey: "a", purchaseInstanceId: bought }] });
    const result = await saveReceipt("user-1", input({
      items: [item(0, { pantryItemId: "cstock0001" }), item(1, { pantryItemId: "cstock0001" }), item(2, { name: "Beans" })],
      groceryList: { id: "cgrocery01", ticks: [{ rowId: 2, lineKey: "a", purchaseInstanceId: bought }, { rowId: 0, lineKey: "gone", purchaseInstanceId: "99999999-9999-4999-8999-999999999999" }] },
    }));
    expect(result).toEqual({ added: 1, updated: 1, tickedOff: 1 });
    expect(client.pantryItem.update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ where: { id: "cstock0001" }, data: { quantity: "4" } }));
    expect(client.groceryPantryTransfer.createMany.mock.calls[0][0].data).toEqual([
      { groceryListId: "cgrocery01", shoppingCycle: 3, purchaseInstanceId: bought, lineKey: "a", pantryItemId: "new-0", quantity: "1", unit: "bag" },
    ]);
    expect(client.groceryList.update).toHaveBeenCalledWith(expect.objectContaining({ data: { revision: { increment: 1 } } }));
    expect(client.aiJob.update.mock.calls[0][0].data).toEqual({ resultJson: result });
    expect(remember).toHaveBeenCalledOnce();
  });

  it("adds a new item when the one to top up is gone or no longer fits", async () => {
    client.pantryItem.findMany.mockResolvedValue([stock("cstock0002", { unit: "can" })]);
    const result = await saveReceipt("user-1", input({ items: [item(0, { pantryItemId: "cstock0001" }), item(1, { pantryItemId: "cstock0002" })] }));
    expect(result).toEqual({ added: 2, updated: 0, tickedOff: 0 });
    expect(client.pantryItem.update).not.toHaveBeenCalled();
    expect(client.pantryItem.findMany.mock.calls[0][0].where).toEqual({ userId: "user-1", id: { in: ["cstock0001", "cstock0002"] } });
  });

  it("returns the first result when the same scan is sent again", async () => {
    const earlier = { added: 1, updated: 0, tickedOff: 0 };
    transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "7" }));
    client.aiJob.findFirst.mockResolvedValue({ resultJson: earlier });
    await expect(saveReceipt("user-1", input())).resolves.toEqual(earlier);
    expect(remember).not.toHaveBeenCalled();
  });

  it("passes on other failures so nothing looks saved", async () => {
    transaction.mockRejectedValue(new Error("offline"));
    await expect(saveReceipt("user-1", input())).rejects.toThrow("offline");
    expect(remember).not.toHaveBeenCalled();
  });
});
