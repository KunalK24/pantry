import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findRecipes: vi.fn(), findPantry: vi.fn(), getWeeklyPlan: vi.fn(), listGroceryLists: vi.fn(), getGroceryList: vi.fn(), listFriendDates: vi.fn(), listUnsavedFriendRecipes: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  recipe: { findMany: mocks.findRecipes }, pantryItem: { findMany: mocks.findPantry },
} }));
vi.mock("@/services/weekly-plan-service", () => ({ getWeeklyPlan: mocks.getWeeklyPlan }));
vi.mock("@/services/named-grocery-list-service", () => ({
  listGroceryLists: mocks.listGroceryLists, getGroceryList: mocks.getGroceryList,
}));

vi.mock("@/services/friend-service", () => ({ listFriendDates: mocks.listFriendDates }));
vi.mock("@/services/shared-recipe-service", () => ({ listUnsavedFriendRecipes: mocks.listUnsavedFriendRecipes }));

import { isHomeResponse, splitExpiring } from "@pantry/shared/home";
import { isPantryPage } from "@pantry/shared/pantry";
import { isRecipeSummaryPage } from "@pantry/shared/recipe";

import { InvalidPageCursorError, takePage } from "@/lib/page-cursor";
import { pantryPageQuerySchema, recipeSummaryQuerySchema } from "@/schemas/list-page";
import { getHome } from "@/services/home-service";
import { listPantryPage } from "@/services/pantry-item-service";
import { listRecipeSummaries } from "@/services/recipe-summary-service";

const userId = "user-1";
type Query = { where?: { id?: { in: string[] } }; take?: number };

function recipeRow(id: string, day: number, ingredient: string) {
  return {
    id, name: `Recipe ${id}`, description: null, mealType: "dinner", timeMinutes: 20, servings: 2, isFavorite: false,
    updatedAt: new Date(Date.UTC(2026, 10, day)), image: null,
    ingredients: [{
      quantity: "1", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null,
      ingredient: { name: ingredient, normalizedName: ingredient.toLowerCase() },
    }],
  };
}

function pantryRow(id: string, name: string, location: string | null, expiresOn: string | null) {
  const date = new Date("2026-11-01T00:00:00.000Z");
  return {
    id, name, normalizedName: name.toLowerCase(), quantity: "1", unit: null, brand: null, modifiers: [],
    packageQuantity: null, packageUnit: null, location, createdAt: date, updatedAt: date,
    expiresOn: expiresOn ? new Date(`${expiresOn}T00:00:00.000Z`) : null,
  };
}

/** Answers like the database for the ID filter, and leaves order to the service. */
const answer = <T extends { id: string }>(rows: T[]) => async ({ where }: Query) =>
  rows.filter(({ id }) => !where?.id || where.id.in.includes(id));

const recipes = [recipeRow("a", 1, "Egg"), recipeRow("b", 3, "Rice"), recipeRow("c", 2, "Egg"), recipeRow("d", 3, "Milk")];
const pantry = [
  pantryRow("1", "Egg", "Fridge", "2026-12-19"),
  pantryRow("2", "Flour", "Pantry", null),
  pantryRow("3", "Cream", "Fridge", "2026-12-23"),
  pantryRow("4", "Foil", null, null),
  pantryRow("5", "Peas", "Freezer", "2026-12-24"),
];

/** Three items added by hand: one to buy, one bought, and one removed. */
function groceryList(recipeIds: string[] = []) {
  const item = (name: string, state: object) => ({
    lineKey: `custom:${name}`, name, baseQuantity: "1", baseUnit: "", quantityOverride: null, unitOverride: null,
    checked: false, dismissed: false, pantryItemId: null, ...state,
  });
  return {
    id: "list", name: "Shop", updatedAt: new Date(0), importedWeeklyPlanId: null,
    recipes: recipeIds.map((recipeId) => ({ recipeId, source: "MANUAL", plannedServings: null })),
    items: [item("Soap", {}), item("Sponge", { checked: true }), item("Candle", { dismissed: true })],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findRecipes.mockImplementation(answer(recipes));
  mocks.findPantry.mockImplementation(answer(pantry));
  mocks.getWeeklyPlan.mockResolvedValue(null);
  mocks.listGroceryLists.mockResolvedValue([]);
  mocks.listFriendDates.mockResolvedValue(new Map());
  mocks.listUnsavedFriendRecipes.mockResolvedValue([]);
});

describe("list pages", () => {
  it("continues after the last row even when that row is gone", () => {
    const rows = [1, 2, 3, 4].map((id) => ({ id }));
    const first = takePage(rows, ({ id }) => [id], { limit: 2 });
    expect(first.rows.map(({ id }) => id)).toEqual([1, 2]);
    const next = takePage(rows.filter(({ id }) => id !== 2), ({ id }) => [id], { limit: 2, cursor: first.nextCursor! });
    expect(next).toEqual({ rows: [{ id: 3 }, { id: 4 }], nextCursor: null });
  });

  it("rejects a cursor from another list", () => {
    const rows = [{ id: 1 }];
    expect(() => takePage(rows, ({ id }) => [id], { cursor: "nonsense" })).toThrow(InvalidPageCursorError);
    const { nextCursor } = takePage([{ id: "a" }, { id: "b" }], ({ id }) => [id], { limit: 1 });
    expect(() => takePage(rows, ({ id }) => [id], { cursor: nextCursor! })).toThrow(InvalidPageCursorError);
  });
});

describe("recipe summaries", () => {
  it("pages newest first without repeating or skipping recipes", async () => {
    const first = await listRecipeSummaries(userId, { limit: 2 });
    expect(isRecipeSummaryPage(JSON.parse(JSON.stringify(first)))).toBe(true);
    expect(first.recipes.map(({ id }) => id)).toEqual(["b", "d"]);
    expect(first.total).toBe(4);
    const second = await listRecipeSummaries(userId, { limit: 2, cursor: first.nextCursor! });
    expect(second.recipes.map(({ id }) => id)).toEqual(["c", "a"]);
    expect(second.nextCursor).toBeNull();
  });

  it("loads ingredients only for the recipes on the page", async () => {
    await listRecipeSummaries(userId, { limit: 1 });
    expect(mocks.findRecipes.mock.calls[0][0].select).toEqual({ id: true, updatedAt: true });
    expect(mocks.findRecipes.mock.calls[1][0].where).toEqual({ userId, id: { in: ["b"] } });
  });

  it("finds recipes that are ready to cook", async () => {
    const ready = await listRecipeSummaries(userId, { ready: true, limit: 1 });
    expect(ready).toMatchObject({ recipes: [{ id: "c", availability: { isReady: true } }], total: 2 });
    expect(ready.nextCursor).not.toBeNull();
  });

  it("limits searches to the user and treats wildcards as text", async () => {
    await listRecipeSummaries(userId, { q: "100%", mealType: "lunch", favorite: true });
    const contains = { contains: "100\\%", mode: "insensitive" };
    expect(mocks.findRecipes.mock.calls[0][0].where).toEqual({
      userId, mealType: "lunch", isFavorite: true,
      OR: [{ name: contains }, { description: contains }, { ingredients: { some: { ingredient: { name: contains } } } }],
    });
  });

  it("finds recipes shared with friends", async () => {
    await listRecipeSummaries(userId, { shared: true });
    expect(mocks.findRecipes.mock.calls[0][0].where).toEqual({ userId, share: { isNot: null } });
  });

  it("validates the query", () => {
    expect(recipeSummaryQuerySchema.safeParse({ limit: "20", ready: "true" }).data).toEqual({ limit: 20, ready: true });
    for (const query of [{ limit: "0" }, { limit: "201" }, { mealType: "brunch" }, { favorite: "yes" }, { shared: "yes" }]) {
      expect(recipeSummaryQuerySchema.safeParse(query).success).toBe(false);
    }
    expect(pantryPageQuerySchema.safeParse({ today: "2026-02-30" }).success).toBe(false);
  });
});

describe("pantry pages", () => {
  const today = "2026-12-20";

  it("groups by location and counts the whole pantry", async () => {
    const first = await listPantryPage(userId, { today, limit: 3 });
    expect(isPantryPage(JSON.parse(JSON.stringify(first)))).toBe(true);
    expect(first.items.map(({ name }) => name)).toEqual(["Cream", "Egg", "Flour"]);
    expect(first.counts).toEqual({ total: 5, expired: 1, expiringSoon: 1, byLocation: { Fridge: 2, Pantry: 1, Freezer: 1 } });
    const second = await listPantryPage(userId, { today, limit: 3, cursor: first.nextCursor! });
    expect(second.items.map(({ name }) => name)).toEqual(["Peas", "Foil"]);
    expect(second.nextCursor).toBeNull();
  });

  it("filters by text, location, and expiry", async () => {
    const names = async (query: object) =>
      (await listPantryPage(userId, { today, ...query })).items.map(({ name }) => name);
    expect(await names({ q: "EG" })).toEqual(["Egg"]);
    expect(await names({ location: "Freezer" })).toEqual(["Peas"]);
    expect(await names({ expiry: "expired" })).toEqual(["Egg"]);
    expect(await names({ expiry: "soon" })).toEqual(["Cream"]);
    expect((await listPantryPage(userId, { today, q: "egg" })).matchesByLocation).toEqual({ Fridge: 1 });
  });
});

describe("home", () => {
  it("keeps food to use soon even when many items have expired", async () => {
    mocks.listGroceryLists.mockResolvedValue([]);
    mocks.findPantry.mockImplementation(answer([
      ...Array.from({ length: 8 }, (_, index) => pantryRow(`old-${index}`, `Old ${index}`, "Fridge", `2026-12-1${index}`)),
      pantryRow("today", "Milk", "Fridge", "2026-12-20"),
      pantryRow("soon", "Spinach", "Fridge", "2026-12-22"),
    ]));

    const { expired, useSoon } = splitExpiring((await getHome(userId, "2026-12-20")).expiring, "2026-12-20");
    expect(expired).toHaveLength(6);
    expect(useSoon.map(({ name }) => name)).toEqual(["Milk", "Spinach"]);
  });

  it("returns only what the screen shows for that day", async () => {
    const meal = (id: string, recipeId: string, dayOffset: number, mealSlot: string | null) =>
      ({ id, recipeId, dayOffset, mealSlot, position: 0, plannedServings: null, cookedMealId: null });
    mocks.getWeeklyPlan.mockResolvedValue({ meals: [
      meal("m1", "b", 6, null), meal("m2", "a", 6, "breakfast"), meal("m3", "c", 5, "dinner"), meal("m4", "gone", 6, "dinner"),
    ] });
    mocks.listGroceryLists.mockResolvedValue([{ id: "list" }]);
    mocks.getGroceryList.mockResolvedValue(groceryList());

    // 20 December 2026 is a Sunday, the last day of its week.
    const home = await getHome(userId, "2026-12-20");
    expect(isHomeResponse(JSON.parse(JSON.stringify(home)))).toBe(true);
    expect(mocks.getWeeklyPlan).toHaveBeenCalledWith(userId, "2026-12-14");
    expect(home.todayMeals.map(({ id, recipe }) => [id, recipe?.id ?? null])).toEqual([["m2", "a"], ["m4", null], ["m1", "b"]]);
    expect(home.recommendations.map(({ recipe }) => recipe.id)).toEqual(["c"]);
    expect(home.expiring.map(({ name }) => name)).toEqual(["Egg", "Cream"]);
    expect(home).toMatchObject({ pantryCount: 5, recipeCount: 4, hasOnlyPlannedMatches: false, groceryList: { name: "Shop", itemCount: 3 } });
  });

  it("sends what reached you from friends this week, and leaves it out of the pantry ideas", async () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
    const shared = (id: string, owner: string, days: number) => ({
      ...recipeRow(id, 1, "Egg"), ingredients: [{ name: "Egg", normalizedName: "egg", quantity: "1", unit: null }],
      imageUrl: null, imageVersion: null, sharedAt: daysAgo(days), owner: { id: owner, name: owner, photoVersion: null }, isNew: false,
    });
    mocks.listFriendDates.mockResolvedValue(new Map([["old", daysAgo(90)], ["recent", daysAgo(2)]]));
    mocks.listUnsavedFriendRecipes.mockResolvedValue([shared("this-week", "old", 6.9), shared("last-week", "old", 7.1), shared("from-new-friend", "recent", 60)]);
    const home = await getHome(userId, "2026-12-20");
    expect(isHomeResponse(JSON.parse(JSON.stringify(home)))).toBe(true);
    expect(home.friends?.hasFriends).toBe(true);
    expect(home.friends?.recipes.map(({ id }) => id)).toEqual(["this-week", "from-new-friend"]);
    expect(home.friendRecommendations?.map(({ id }) => id)).toEqual(["last-week"]);

    mocks.listUnsavedFriendRecipes.mockResolvedValue(["1", "2", "3", "4", "5"].map((id) => shared(id, "old", 1)));
    expect((await getHome(userId, "2026-12-20")).friends?.recipes.map(({ id }) => id)).toEqual(["1", "2", "3", "4"]);
  });

  it("still loads when friends cannot", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.listFriendDates.mockRejectedValue(new Error("offline"));
    mocks.listUnsavedFriendRecipes.mockRejectedValue(new Error("offline"));
    const home = await getHome(userId, "2026-12-20");
    expect(isHomeResponse(JSON.parse(JSON.stringify(home)))).toBe(true);
    expect(home).toMatchObject({ recipeCount: 4, friendRecommendations: [] });
    expect(home.friends).toBeUndefined();
  });

  it("suggests only recipes with more than half of the ingredients on hand", async () => {
    const withIngredients = (id: string, names: string[]) => ({
      ...recipeRow(id, 1, "Egg"), ingredients: names.flatMap((name) => recipeRow(id, 1, name).ingredients),
    });
    mocks.listGroceryLists.mockResolvedValue([]);
    mocks.findRecipes.mockImplementation(answer([
      withIngredients("half", ["Egg", "Saffron"]),
      withIngredients("most", ["Egg", "Flour", "Saffron"]),
      withIngredients("few", ["Egg", "Saffron", "Truffle"]),
    ]));

    const home = await getHome(userId, "2026-12-20");
    expect(home.recommendations.map(({ recipe, coveredCount, total }) => [recipe.id, coveredCount, total])).toEqual([["most", 2, 3]]);
    expect(home.hasOnlyPlannedMatches).toBe(false);
  });

  it("counts what is left to buy, recalculated and as saved", async () => {
    mocks.listGroceryLists.mockResolvedValue([{ id: "list" }, { id: "older" }]);
    // Recipe b needs rice and d needs milk. Neither was on the list when it was saved, and the pantry has the egg for a.
    mocks.getGroceryList.mockResolvedValue(groceryList(["a", "b", "d"]));

    const home = await getHome(userId, "2026-12-20");
    expect(mocks.getGroceryList).toHaveBeenCalledWith(userId, "list");
    expect(home.groceryList).toMatchObject({ savedToBuyCount: 1, toBuyCount: 3 });
  });

  it("still loads when the list uses a recipe that is gone", async () => {
    mocks.listGroceryLists.mockResolvedValue([{ id: "list" }]);
    mocks.getGroceryList.mockResolvedValue(groceryList(["gone"]));

    expect((await getHome(userId, "2026-12-20")).groceryList).toMatchObject({ savedToBuyCount: 1, toBuyCount: 1 });
  });
});
