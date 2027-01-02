import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  updateList: vi.fn(),
  findSavedList: vi.fn(),
  deleteRecipes: vi.fn(),
  deleteItems: vi.fn(),
  createItems: vi.fn(),
  createRecipes: vi.fn(),
  countRecipes: vi.fn(),
  countPantryItems: vi.fn(),
  renameList: vi.fn(),
  findOwnedList: vi.fn(),
  findRenamedList: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
    groceryList: {
      updateMany: mocks.renameList,
      findFirst: mocks.findOwnedList,
      findUniqueOrThrow: mocks.findRenamedList,
    },
    recipe: { count: mocks.countRecipes },
    pantryItem: { count: mocks.countPantryItems },
  },
}));

import {
  getGroceryList,
  NamedGroceryListNotFoundError,
  NamedGroceryListReferenceError,
  NamedGroceryListRevisionConflictError,
  renameGroceryList,
  saveGroceryList,
} from "@/services/named-grocery-list-service";
import { namedGroceryListSaveSchema } from "@/schemas/grocery-list";

const id = "cm42345678901234567890123";
const pantryItemId = "cm22345678901234567890123";
const input = {
  expectedRevision: 0,
  importedWeeklyPlanId: null,
  recipes: [],
  items: [{
    lineKey: "custom:abc",
    name: "Apples",
    baseQuantity: "2",
    baseUnit: "bags",
    quantityOverride: null,
    unitOverride: null,
    checked: false,
    dismissed: false,
    pantryItemId: null,
  }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (operation) => operation({
    groceryList: {
      updateMany: mocks.updateList,
      findUniqueOrThrow: mocks.findSavedList,
    },
    groceryListRecipe: { deleteMany: mocks.deleteRecipes, createMany: mocks.createRecipes },
    groceryItem: { deleteMany: mocks.deleteItems, createMany: mocks.createItems },
  }));
});

it("normalizes manual grocery names and decimal quantities across save and read", async () => {
  const rawItem = { ...input.items[0], name: "APPLES", baseQuantity: "1.5", quantityOverride: "0.25" };
  const parsed = namedGroceryListSaveSchema.parse({ ...input, items: [rawItem] });
  expect(parsed.items[0]).toMatchObject({ name: "Apples", baseQuantity: "1 1/2", quantityOverride: "1/4" });

  mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], items: [{ ...rawItem, purchaseInstanceId: "instance-1" }] });
  await expect(getGroceryList("user-1", id)).resolves.toMatchObject({
    items: [{ name: "Apples", baseQuantity: "1 1/2", quantityOverride: "1/4" }],
  });
});

describe("renameGroceryList", () => {
  it("increments the revision only when the loaded version still matches", async () => {
    mocks.renameList.mockResolvedValue({ count: 1 });
    mocks.findRenamedList.mockResolvedValue({ id, name: "Market", revision: 2, shoppingCycle: 1, pantryTransfers: [], items: [] });
    await expect(renameGroceryList("user-1", id, "Market", 1))
      .resolves.toMatchObject({ name: "Market", revision: 2 });
    expect(mocks.renameList).toHaveBeenCalledWith({
      where: { userId: "user-1", id, revision: 1 },
      data: { name: "Market", revision: { increment: 1 } },
    });
  });

  it("reports a conflict when another client renamed the list", async () => {
    mocks.renameList.mockResolvedValue({ count: 0 });
    mocks.findOwnedList.mockResolvedValue({ id });
    await expect(renameGroceryList("user-1", id, "Market", 1))
      .rejects.toBeInstanceOf(NamedGroceryListRevisionConflictError);
  });
});

describe("saveGroceryList", () => {
  it("replaces a user's list and saves manual items", async () => {
    mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], recipes: [], items: [] });
    mocks.updateList.mockResolvedValue({ count: 1 });
    mocks.findSavedList.mockResolvedValue({ id, name: "Weekly", shoppingCycle: 1, pantryTransfers: [], ...input, items: input.items.map((item) => ({ ...item, purchaseInstanceId: "instance-1" })) });

    await expect(saveGroceryList("user-1", id, input)).resolves.toMatchObject({
      id,
      name: "Weekly",
    });
    expect(mocks.findOwnedList).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "user-1", id } }));
    expect(mocks.createItems).toHaveBeenCalledWith({
      data: [{ groceryListId: id, ...input.items[0], purchaseInstanceId: expect.any(String) }],
    });
    expect(mocks.updateList).toHaveBeenCalledWith({
      where: { id, userId: "user-1", revision: 0 },
      data: { importedWeeklyPlanId: null, revision: { increment: 1 } },
    });
  });

  it("keeps a transferred line's identity when pantry recalculation changes its base amount", async () => {
    const prior = { ...input.items[0], baseQuantity: "2", purchaseInstanceId: "purchase-before-recalculation" };
    const recalculated = { ...input.items[0], baseQuantity: "1" };
    mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], recipes: [], items: [prior] });
    mocks.updateList.mockResolvedValue({ count: 1 });
    mocks.findSavedList.mockResolvedValue({
      id, name: "Weekly", shoppingCycle: 1,
      pantryTransfers: [{ shoppingCycle: 1, purchaseInstanceId: prior.purchaseInstanceId }],
      recipes: [], items: [{ ...recalculated, purchaseInstanceId: prior.purchaseInstanceId }],
    });

    const saved = await saveGroceryList("user-1", id, { ...input, items: [recalculated] });
    expect(mocks.createItems).toHaveBeenCalledWith({ data: [{
      groceryListId: id, ...recalculated, purchaseInstanceId: prior.purchaseInstanceId,
    }] });
    expect(saved.items[0].transferred).toBe(true);
  });

  it("keeps a purchase's identity when its old row gets the new kind of key", async () => {
    const old = {
      ...input.items[0], lineKey: 'computed:["kosher salt for chicken","ml"]', name: "Kosher Salt For Chicken",
      pantryItemId: null, purchaseInstanceId: "purchase-1",
    };
    const combined = { ...input.items[0], lineKey: 'recipe:["kosher salt"]', name: "Kosher Salt", pantryItemId: null };
    const savedIdentity = async (items: object[]) => {
      mocks.createItems.mockClear();
      mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], recipes: [], items });
      mocks.updateList.mockResolvedValue({ count: 1 });
      mocks.findSavedList.mockResolvedValue({
        id, name: "Weekly", shoppingCycle: 1, pantryTransfers: [], recipes: [], items: [],
      });
      await saveGroceryList("user-1", id, { ...input, items: [combined] });
      return mocks.createItems.mock.calls[0][0].data[0].purchaseInstanceId;
    };

    expect(await savedIdentity([old])).toBe("purchase-1");
    const second = { ...old, lineKey: 'unresolved:["kosher salt"]', name: "Kosher Salt", purchaseInstanceId: "purchase-2" };
    expect(["purchase-1", "purchase-2"]).not.toContain(await savedIdentity([old, second]));
  });

  it("remembers what was moved to the pantry when a cleared list is restored", async () => {
    mocks.findOwnedList.mockResolvedValue({
      id, recipes: [], items: [], shoppingCycle: 2,
      pantryTransfers: [{ shoppingCycle: 2, purchaseInstanceId: "moved" }, { shoppingCycle: 1, purchaseInstanceId: "last-trip" }],
    });
    mocks.updateList.mockResolvedValue({ count: 1 });
    mocks.findSavedList.mockResolvedValue({ id, shoppingCycle: 2, pantryTransfers: [], recipes: [], items: [] });
    const restored = ["moved", "last-trip", "made-up"].map((purchaseInstanceId) => ({ ...input.items[0], lineKey: purchaseInstanceId, purchaseInstanceId }));

    await saveGroceryList("user-1", id, { ...input, items: restored });
    const [moved, ...others] = mocks.createItems.mock.calls[0][0].data.map((item: { purchaseInstanceId: string }) => item.purchaseInstanceId);
    expect(moved).toBe("moved");
    expect(others).not.toContain("last-trip");
    expect(others).not.toContain("made-up");
  });

  it("replaces the list's recipes only when they changed", async () => {
    const recipe = { recipeId: "recipe-1", source: "MANUAL" as const, plannedServings: 2 };
    mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], recipes: [recipe], items: [] });
    mocks.countRecipes.mockResolvedValue(1);
    mocks.updateList.mockResolvedValue({ count: 1 });
    mocks.findSavedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], items: [] });

    await saveGroceryList("user-1", id, { ...input, recipes: [recipe] });
    expect(mocks.deleteRecipes).not.toHaveBeenCalled();
    expect(mocks.createRecipes).not.toHaveBeenCalled();

    await saveGroceryList("user-1", id, { ...input, recipes: [{ ...recipe, plannedServings: 4 }] });
    expect(mocks.deleteRecipes).toHaveBeenCalledOnce();
    expect(mocks.createRecipes).toHaveBeenCalledWith({ data: [{ groceryListId: id, ...recipe, plannedServings: 4 }] });
  });

  it("does not modify another user's list", async () => {
    mocks.findOwnedList.mockResolvedValue(null);
    await expect(saveGroceryList("user-1", id, input)).rejects.toBeInstanceOf(
      NamedGroceryListNotFoundError,
    );
    expect(mocks.updateList).not.toHaveBeenCalled();
    expect(mocks.deleteItems).not.toHaveBeenCalled();
  });

  it("rejects a pantry item that belongs to another user", async () => {
    mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], recipes: [], items: [] });
    mocks.countPantryItems.mockResolvedValue(0);
    await expect(saveGroceryList("user-1", id, {
      ...input,
      items: [{ ...input.items[0], pantryItemId }],
    })).rejects.toBeInstanceOf(NamedGroceryListReferenceError);
    expect(mocks.deleteItems).not.toHaveBeenCalled();
  });

  it("rejects stale edits without replacing list rows", async () => {
    mocks.findOwnedList.mockResolvedValue({ id, shoppingCycle: 1, pantryTransfers: [], recipes: [], items: [] });
    mocks.updateList.mockResolvedValue({ count: 0 });
    await expect(saveGroceryList("user-1", id, input))
      .rejects.toBeInstanceOf(NamedGroceryListRevisionConflictError);
    expect(mocks.deleteRecipes).not.toHaveBeenCalled();
    expect(mocks.deleteItems).not.toHaveBeenCalled();
  });
});
