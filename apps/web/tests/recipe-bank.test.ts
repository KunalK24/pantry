import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  ingredient: { createMany: vi.fn() },
  pantryItem: { findMany: vi.fn() },
  staple: { findMany: vi.fn() },
  user: { findUnique: vi.fn() },
  recipe: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
}));
const getStapleNames = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/services/staple-service", () => ({ getStapleNames }));

import { isRecipeSummaryPage } from "@pantry/shared/recipe";
import { addAvoidedFoods, bankRecipeListPath, isBankRecipeDetail, noBankFilters, type AvoidGroup, type Diet } from "@pantry/shared/recipe-bank";

import { Prisma } from "@/generated/prisma/client";
import { findBlockedText, recipeContent } from "@/lib/content-filter";
import { bankRecipes, listedBankRecipes } from "@/lib/recipe-bank";
import { avoidsFoods } from "@/lib/recipe-bank-avoid";
import { bankRecipeQuerySchema } from "@/schemas/list-page";
import { recipeInputSchema } from "@/schemas/recipe";
import { BankRecipeNotFoundError, getBankRecipe, listBankRecipes, listUnsavedBankRecipes, saveBankRecipe } from "@/services/recipe-bank-service";

const item = (name: string, quantity = "4", unit: string | null = null) => ({
  id: name, name, normalizedName: name.toLowerCase(), quantity, unit, brand: null, modifiers: [], packageQuantity: null, packageUnit: null,
  location: null, expiresOn: null, createdAt: new Date(), updatedAt: new Date(),
});
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((work: Promise<unknown>[]) => Promise.all(work));
  db.pantryItem.findMany.mockResolvedValue([]);
  db.recipe.findUnique.mockResolvedValue(null);
  db.recipe.findMany.mockResolvedValue([]);
  getStapleNames.mockResolvedValue(new Set());
});

describe("the recipe collection", () => {
  it("has no repeated IDs or names", () => {
    expect(new Set(bankRecipes.map(({ id }) => id)).size).toBe(bankRecipes.length);
    expect(new Set(bankRecipes.map(({ name }) => name)).size).toBe(bankRecipes.length);
  });

  it.each(bankRecipes.map((recipe) => [recipe.name, recipe] as const))("%s can be used and saved", (_, recipe) => {
    // Only the federal pages whose reuse rules were read. See docs/recipe-bank.md.
    expect(recipe.sourceUrl).toMatch(/^https:\/\/(www\.nhlbi\.nih\.gov\/health\/heart-healthy-living\/healthy-foods\/healthy-eating-recipes|medlineplus\.gov\/recipes)\//u);
    expect(recipe.servings).toBeGreaterThan(0);
    expect(recipe.timeMinutes).toBeGreaterThan(0);
    const input = recipeInputSchema.parse({
      ...recipe, ingredients: recipe.ingredients.map((line) => ({ ...line, quantity: line.quantity ?? "", unit: line.unit ?? undefined })),
    });
    expect(findBlockedText(recipeContent(input))).toBeFalsy();
    const text = recipe.instructions.join(" ");
    // Links to other steps, notes and health promises were taken out.
    expect(text).not.toMatch(/\bstep \d|note below|heart[- ]healthy|cholesterol|food ?hero/iu);
    expect(recipe.description).not.toMatch(/healthy|\blow[- ]|\bfat\b|sodium|cholesterol/iu);
  });

  it("gives a safe temperature for poultry, fish and ground meat", () => {
    for (const { name, ingredients, instructions } of bankRecipes) {
      const text = instructions.join(" ");
      const has = (pattern: RegExp) => ingredients.some((line) => pattern.test(line.name) && !/broth|bouillon|cooked/iu.test(line.name));
      if (has(/chicken|ground turkey/iu)) {
        expect(text, name).toMatch(/165 ?°F/u);
      }
      if (has(/salmon|tuna|cod|tilapia|fish/iu)) {
        expect(text, name).toMatch(/145 ?°F/u);
      }
      if (has(/ground beef/iu)) {
        expect(text, name).toMatch(/16[05] ?°F/u);
      }
      if (has(/honey/iu)) {
        expect(text, name).toMatch(/honey to children under 1/u);
      }
    }
  });
});

describe("recipe ideas", () => {
  it("puts the recipes with the most on hand first, and finds by ingredient", async () => {
    db.pantryItem.findMany.mockResolvedValue([item("Milk", "4", "cup"), item("Mango"), item("Banana"), item("Ice Cubes")]);
    const page = wire(await listBankRecipes("me", { limit: 5 }));
    expect(isRecipeSummaryPage(page)).toBe(true);
    expect(page.recipes[0].name).toBe("Mango Shake");
    expect(page.recipes[0].availability.isReady).toBe(true);
    expect(page.total).toBe(bankRecipes.length);
    const next = await listBankRecipes("me", { limit: 200, cursor: page.nextCursor });
    expect(next.recipes).toHaveLength(bankRecipes.length - 5);
    expect((await listBankRecipes("me", { q: "PLANTAIN" })).recipes.map(({ name }) => name)).toEqual(["Caribbean Pink Beans"]);
  });

  it("keeps recipes that are ready, or missing three ingredients or fewer", async () => {
    db.pantryItem.findMany.mockResolvedValue([item("Milk", "4", "cup"), item("Mango"), item("Banana"), item("Ice Cubes")]);
    const ready = await listBankRecipes("me", { fit: "ready" });
    expect(ready.recipes.map(({ name }) => name)).toEqual(["Mango Shake"]);
    expect(ready.total).toBe(1);
    const almost = (await listBankRecipes("me", { fit: "almost" })).recipes;
    expect(almost.length).toBeGreaterThan(1);
    expect(almost.every(({ availability: { available, total } }) => total - available <= 3)).toBe(true);
    expect((await listBankRecipes("me", { fit: "ready", avoid: ["dairy"] })).total).toBe(0);
  });

  it("reads the filters the apps send", () => {
    const filters = addAvoidedFoods({ fit: "almost", diet: "vegan", groups: ["dairy", "nuts"], foods: ["cod"] }, " Jalapeño & lime,  cod, Brown   rice,");
    const query = (path: string) => bankRecipeQuerySchema.safeParse(Object.fromEntries(new URL(path, "http://x").searchParams));
    expect(query(bankRecipeListPath(" soup ", filters)).data).toEqual({
      q: "soup", fit: "almost", diet: "vegan", avoid: ["dairy", "nuts"], without: ["cod", "jalapeño & lime", "brown rice"],
    });
    expect(bankRecipeListPath("", noBankFilters)).toBe("/api/recipe-bank?view=summary");
    expect(query("/?avoid=plastic").success).toBe(false);
    expect(query("/?diet=keto").success).toBe(false);
  });

  it("does not put a recipe first only because of staples", async () => {
    getStapleNames.mockResolvedValue(new Set(["salt", "black pepper", "olive oil", "cooking spray"]));
    const { recipes } = await listBankRecipes("me", {});
    expect(recipes.map(({ name }) => name)).toEqual(listedBankRecipes.map(({ name }) => name).sort());
  });

  it("shows one recipe with its source and this person's copy", async () => {
    db.recipe.findUnique.mockResolvedValue({ id: "copy" });
    const detail = wire(await getBankRecipe("me", "nhlbi-lentil-soup"));
    expect(isBankRecipeDetail(detail)).toBe(true);
    expect(detail).toMatchObject({ savedRecipeId: "copy", sourceUrl: expect.stringContaining("nhlbi.nih.gov") });
    expect(detail.availability.ingredients).toHaveLength(detail.ingredients.length);
    await expect(getBankRecipe("me", "missing")).rejects.toBeInstanceOf(BankRecipeNotFoundError);
  });

  it("leaves saved recipes out of Home", async () => {
    db.recipe.findMany.mockResolvedValue([{ savedFromRecipeId: "nhlbi-lentil-soup" }]);
    const ids = (await listUnsavedBankRecipes("me")).map(({ id }) => id);
    expect(ids).toHaveLength(bankRecipes.length - 1);
    expect(ids).not.toContain("nhlbi-lentil-soup");
  });

  it("saves one copy with its source, even when tapped twice", async () => {
    db.recipe.create.mockResolvedValueOnce({ id: "copy", ingredients: [], image: null, share: null });
    expect(await saveBankRecipe("me", "nhlbi-lentil-soup")).toBe("copy");
    expect(db.recipe.create.mock.calls[0][0].data).toMatchObject({
      userId: "me", savedFromRecipeId: "nhlbi-lentil-soup", name: "Lentil Soup", sourceUrl: expect.stringContaining("nhlbi.nih.gov"),
    });

    db.recipe.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "copy" });
    db.recipe.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("taken", { code: "P2002", clientVersion: "test" }));
    expect(await saveBankRecipe("me", "nhlbi-lentil-soup")).toBe("copy");

    db.recipe.findUnique.mockResolvedValue({ id: "copy" });
    expect(await saveBankRecipe("me", "nhlbi-lentil-soup")).toBe("copy");
    expect(db.recipe.create).toHaveBeenCalledTimes(2);
  });
});

describe("foods to avoid", () => {
  const leftOut = (groups: AvoidGroup[], foods: string[] = []) => {
    const isAllowed = avoidsFoods(groups, foods);
    return bankRecipes.filter((recipe) => !isAllowed(recipe)).map(({ id }) => id.replace("nhlbi-", ""));
  };

  // Read by hand against every ingredient. A new recipe has to be added to the groups it belongs in.
  it.each<[AvoidGroup, string]>([
    ["meat", "20-minute-chicken-creole asian-style-steamed-salmon braised-cod-leeks chicken-and-mushroom-fricassee chicken-and-rice chicken-chile-stew chicken-picadillo hawaiian-huli-huli-chicken heavenly-chicken-angel-hair-pasta homemade-turkey-soup mushroom-penne pita-pizzas pupusas-revueltas quick-beef-casserole red-beans-and-rice sauteed-mung-beans spicy-southern-barbecued-chicken stir-fried-beef-and-potatoes turkey-and-beef-meatballs-whole turkey-bolognese-shell-pasta"],
    ["fish", "asian-style-steamed-salmon baked-fish baked-salmon-dijon baked-tilapia-tomatoes braised-cod-leeks grilled-tuna-chickpea-and-spinach spicy-southern-barbecued-chicken"],
    ["shellfish", "sauteed-mung-beans"],
    ["dairy", "baked-fish baked-salmon-dijon braised-cod-leeks chicken-and-mushroom-fricassee classic-honey-flan classic-macaroni-and-cheese cold-fusilli-pasta-summer creamy-squash-soup-shredded-apples mango-shake mushroom-penne oatmeal-pecan-waffles-or-pancakes pasta-caprese pita-pizzas pupusas-revueltas strawberry-banana-yogurt-parfait summer-breeze-smoothie sweet-potato-custard turkey-and-beef-meatballs-whole turkey-bolognese-shell-pasta winter-crisp zesty-tomato-soup zucchini-medley"],
    ["eggs", "apple-coffee-cake asparagus-lemon-sauce classic-honey-flan classic-macaroni-and-cheese oatmeal-pecan-waffles-or-pancakes savory-potato-salad sweet-potato-custard"],
    ["gluten", "apple-coffee-cake asian-style-steamed-salmon baked-fish classic-macaroni-and-cheese cold-fusilli-pasta-summer couscous-carrots-walnuts-and hawaiian-huli-huli-chicken heavenly-chicken-angel-hair-pasta homemade-turkey-soup mushroom-penne oatmeal-pecan-waffles-or-pancakes pasta-caprese pita-pizzas spicy-southern-barbecued-chicken strawberry-banana-yogurt-parfait turkey-and-beef-meatballs-whole turkey-bolognese-shell-pasta vegetable-stew wiki-fast-rice winter-crisp zesty-tomato-soup"],
    ["nuts", "apple-coffee-cake autumn-salad baby-spinach-golden-raisins-and couscous-carrots-walnuts-and oatmeal-pecan-waffles-or-pancakes"],
    ["soy", "asian-style-steamed-salmon asparagus-lemon-sauce hawaiian-huli-huli-chicken savory-potato-salad spicy-southern-barbecued-chicken turkey-and-beef-meatballs-whole vegetable-stew wiki-fast-rice winter-crisp"],
  ])("%s", (group, expected) => {
    expect(leftOut([group]).sort()).toEqual(expected.split(" ").sort());
  });

  it("keeps only recipes that fit a diet", async () => {
    const fits = (diet: Diet) => bankRecipes.filter(avoidsFoods([], [], diet)).map(({ id }) => id.replace("nhlbi-", "")).sort();
    // Read by hand against every ingredient, like the groups above.
    expect(fits("vegan")).toEqual("autumn-salad baby-spinach-golden-raisins-and baked-french-fries caribbean-pink-beans couscous-carrots-walnuts-and flavorful-green-beans lentil-soup oven-fried-yucca roasted-beets-orange-sauce tropical-fruit-compote tuscan-beans-tomatoes-and-oregano vegetable-stew wiki-fast-rice".split(" "));
    // Honey is the only thing that keeps this one from being vegan.
    expect(fits("vegetarian")).toContain("rainbow-fruit-salad");
    expect(fits("vegetarian")).toEqual(fits("pescatarian").filter((id) => !leftOut(["fish", "shellfish"]).includes(id)));
    expect(fits("pescatarian")).toContain("baked-fish");
    expect(fits("pescatarian").filter((id) => leftOut(["meat"]).includes(id))).toEqual([]);
    expect((await listBankRecipes("me", { diet: "vegan", avoid: ["nuts"] })).total).toBe(10);
  });

  it("understands typed foods", () => {
    expect(leftOut([], ["Milk"])).toEqual(leftOut(["dairy"]));
    expect(leftOut([], ["nuts"])).toEqual(leftOut(["nuts"]));
    expect(leftOut([], ["no nuts"])).toEqual(leftOut(["nuts"]));
    expect(leftOut([], ["Gluten-free"])).toEqual(leftOut(["gluten"]));
    expect(leftOut([], ["green onions"])).toEqual(leftOut([], ["scallion"]));
    expect(leftOut([], ["cheese"])).toContain("pasta-caprese");
    // Not every recipe with olive oil or black pepper.
    expect(leftOut([], ["olives"])).toHaveLength(4);
    expect(leftOut([], ["pepper"])).toHaveLength(11);
    // Named in a note, but not an ingredient.
    expect(leftOut([], ["beef"])).toHaveLength(3);
    expect(leftOut([], ["mushrooms", "shrimp"])).toHaveLength(6);
    expect(leftOut([], ["!!", "zzz"])).toEqual([]);
  });
});
