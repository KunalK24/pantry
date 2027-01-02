import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  const model = () => ({
    create: vi.fn(), createMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn(),
    findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(),
  });
  return {
    pantryItem: model(), recipe: model(), recipeShare: model(), ingredient: model(), staple: model(), groceryList: model(), weeklyPlan: model(),
    user: model(), approvedEmail: model(), aiJob: model(), $transaction: vi.fn(),
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth", () => ({
  requireAuth: async () => ({ user: { id: "me" }, response: null }),
  checkRequestOrigin: () => null, checkNativeRequestOrigin: () => null, sessionCookie: () => "",
}));
vi.mock("@/lib/auth-rate-limit", () => ({ checkAuthRateLimit: async () => ({ status: "allowed" }) }));

import { PATCH as renameAccount } from "@/app/api/account/profile/route";
import { POST as signUp } from "@/app/api/auth/sign-up/route";
import { POST as saveFriendRecipe } from "@/app/api/friends/recipes/[id]/save/route";
import { PATCH as shareRecipes } from "@/app/api/friends/shared/route";
import { PATCH as renameList, PUT as saveList } from "@/app/api/grocery-lists/[id]/route";
import { POST as transferToPantry } from "@/app/api/grocery-lists/[id]/transfer-to-pantry/route";
import { POST as createList } from "@/app/api/grocery-lists/route";
import { POST as mobileSignUp } from "@/app/api/mobile/auth/sign-up/route";
import { PUT as updateItem } from "@/app/api/pantry-items/[id]/route";
import { POST as saveReceipt } from "@/app/api/pantry-items/from-receipt/route";
import { POST as createItem } from "@/app/api/pantry-items/route";
import { PATCH as patchRecipe, PUT as updateRecipe } from "@/app/api/recipes/[id]/route";
import { POST as createRecipe } from "@/app/api/recipes/route";
import { POST as addStaple } from "@/app/api/staples/route";

const id = "cm12345678901234567890123";
const context = { params: Promise.resolve({ id }) };
const request = (body: unknown) => new Request("http://localhost/api", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

const recipe = { name: "Soup", instructions: ["Boil."], ingredients: [{ name: "Water", quantity: "1" }] };
const groceryItem = {
  lineKey: "custom:a", name: "Apples", baseQuantity: "1", baseUnit: "", quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null,
};
const list = (items: object[]) => ({ importedWeeklyPlanId: null, recipes: [], items, expectedRevision: 0 });
const account = { email: "a@example.com", password: "test-password", inviteToken: "a".repeat(43) };
const receipt = (name: string) => ({ scanId: "11111111-1111-4111-8111-111111111111", store: null, items: [{ rowId: 0, name }], corrections: [] });
const savedRecipe = (change: object = {}) => ({
  id, name: "Soup", description: null, instructions: ["Boil."], sourceUrl: null, share: null, image: null, savedFromUser: null, userId: "friend",
  ingredients: [{ quantity: "1", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null, position: 0, ingredient: { name: "Water", normalizedName: "water" } }],
  ...change,
});
const savedItem = (name: string) => ({ name, modifiers: [], quantity: null, unit: null, brand: null, location: null, expiresOn: null });

beforeEach(() => {
  vi.resetAllMocks();
  db.pantryItem.findUnique.mockResolvedValue(savedItem("Milk"));
  db.recipe.findUnique.mockResolvedValue(savedRecipe());
  db.groceryList.findFirst.mockResolvedValue({ id, recipes: [], items: [] });
  db.staple.count.mockResolvedValue(0);
});

function expectNothingSaved() {
  expect(db.$transaction).not.toHaveBeenCalled();
  for (const model of Object.values(db)) {
    if (typeof model === "object") {
      for (const write of ["create", "createMany", "update", "updateMany", "upsert", "deleteMany"] as const) {
        expect(model[write]).not.toHaveBeenCalled();
      }
    }
  }
}

describe("blocked words are turned away with the words named, and nothing is saved", () => {
  it.each<[string, string, () => Promise<Response>]>([
    ["a new pantry item", "Cocaine", () => createItem(request({ name: "Cocaine" }))],
    ["a pantry item's place", "sluts", () => createItem(request({ name: "Milk", location: "sluts" }))],
    ["a changed pantry item", "Heroin", () => updateItem(request({ name: "Heroin" }), context)],
    ["a receipt", "Rat Poison", () => saveReceipt(request(receipt("Rat Poison")))],
    ["a new recipe's name", "Meth", () => createRecipe(request({ ...recipe, name: "Meth cookies" }))],
    ["a new recipe's description", "faggot", () => createRecipe(request({ ...recipe, description: "You faggot" }))],
    ["a new recipe's steps", "kill yourself", () => createRecipe(request({ ...recipe, instructions: ["Then kill yourself."] }))],
    ["a new recipe's ingredient", "Bleach", () => createRecipe(request({ ...recipe, ingredients: [{ name: "Bleach", quantity: "1" }] }))],
    ["a changed recipe", "Marijuana", () => updateRecipe(request({ ...recipe, ingredients: [{ name: "Marijuana", quantity: "1" }] }), context)],
    ["a recipe's notes", "kill yourself", () => patchRecipe(request({ note: { before: null, after: "Then kill yourself." } }), context)],
    ["a staple", "cyanide", () => addStaple(request({ name: "cyanide" }))],
    ["a new grocery list", "Porn", () => createList(request({ name: "Porn" }))],
    ["a renamed grocery list", "Porn", () => renameList(request({ name: "Porn", expectedRevision: 0 }), context)],
    ["a grocery item", "Fentanyl", () => saveList(request(list([{ ...groceryItem, name: "Fentanyl" }])), context)],
    ["a place chosen when moving groceries", "slut", () => transferToPantry(request({ expectedRevision: 0, shoppingCycle: 1, items: [{
      lineKey: "custom:a", purchaseInstanceId: "11111111-1111-4111-8111-111111111111", quantity: "1", unit: "", location: "slut", expiresOn: null, action: "create",
    }] }), context)],
    ["an account name", "Hitler", () => renameAccount(request({ name: "Hitler" }))],
    ["a name at sign-up", "Hitler", () => signUp(request({ ...account, name: "Hitler" }))],
    ["a name at sign-up on iPhone", "Hitler", () => mobileSignUp(request({ ...account, name: "Hitler" }))],
  ])("%s", async (_place, blocked, send) => {
    const response = await send();
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: `Pantry can’t save “${blocked}”. Please remove or change it.`, code: "CONTENT_BLOCKED" });
    expectNothingSaved();
  });
});

describe("words saved before the filter", () => {
  it("do not stop other changes to a pantry item", async () => {
    db.pantryItem.findUnique.mockResolvedValue(savedItem("Cocaine"));
    db.pantryItem.update.mockResolvedValue(savedItem("Cocaine"));
    expect((await updateItem(request({ name: "Cocaine", quantity: "2" }), context)).status).toBe(200);
  });

  it("do not stop other changes to a grocery list, but new ones are blocked", async () => {
    db.groceryList.findFirst.mockResolvedValue({ id, recipes: [], items: [{ ...groceryItem, name: "Heroin" }], pantryTransfers: [], shoppingCycle: 1 });
    db.$transaction.mockResolvedValue({ id });
    const old = { ...groceryItem, name: "Heroin" };
    expect((await saveList(request(list([old, { ...groceryItem, lineKey: "custom:b" }])), context)).status).toBe(200);
    expect((await saveList(request(list([old, { ...groceryItem, lineKey: "custom:b", name: "Cocaine" }])), context)).status).toBe(422);
  });
});

describe("sharing", () => {
  const share = (isShared: boolean) => shareRecipes(request({ recipeIds: [id], isShared }));

  it("turns away an old recipe with blocked words, and says which recipe", async () => {
    db.recipe.findMany.mockResolvedValue([savedRecipe({ instructions: ["Then kill yourself."] })]);
    const response = await share(true);
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: "“Soup” can’t be shared because it has “kill yourself” in it. Please remove or change that first.", code: "CONTENT_BLOCKED",
    });
    expectNothingSaved();
  });

  it("allows ordinary recipes, and never stops someone from unsharing", async () => {
    db.recipe.count.mockResolvedValue(1);
    db.recipe.findMany.mockResolvedValue([savedRecipe()]);
    expect((await share(true)).status).toBe(200);
    db.recipe.findMany.mockResolvedValue([savedRecipe({ name: "Meth" })]);
    expect((await share(false)).status).toBe(200);
    expect(db.recipeShare.deleteMany).toHaveBeenCalled();
  });

  it("does not copy a friend's recipe that has blocked words", async () => {
    db.recipe.findUnique.mockResolvedValue(null);
    db.recipe.findFirst.mockResolvedValue(savedRecipe({ name: "Cocaine cake" }));
    const response = await saveFriendRecipe(request({}), context);
    expect(response.status).toBe(422);
    expect((await response.json()).error).toContain("can’t be saved");
    expectNothingSaved();
  });
});
