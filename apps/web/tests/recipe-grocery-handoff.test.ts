import { afterEach, describe, expect, it, vi } from "vitest";

import { addRecipeToGroceryList, GroceryHandoffError } from "@/lib/recipe-grocery-handoff";

const recipeId = "cm12345678901234567890123";
const existingRecipeId = "cm22345678901234567890123";
const listId = "cm32345678901234567890123";
const pantryItemId = "cm42345678901234567890123";

const manualItem = {
  lineKey: "custom:milk",
  name: "Milk",
  baseQuantity: "1",
  baseUnit: "carton",
  quantityOverride: null,
  unitOverride: null,
  checked: false,
  dismissed: false,
  pantryItemId: null,
};

const list = {
  id: listId,
  name: "Weekend shop",
  revision: 4,
  importedWeeklyPlanId: null,
  recipes: [{ recipeId: existingRecipeId, source: "MANUAL" }],
  items: [manualItem, { ...manualItem, lineKey: "pantry:eggs", pantryItemId }],
};

afterEach(() => vi.unstubAllGlobals());

describe("recipe grocery handoff", () => {
  it("preserves saved sources and manual items when adding a recipe", async () => {
    const snapshot = {
      importedWeeklyPlanId: null,
      recipes: [...list.recipes, { recipeId, source: "MANUAL" }],
      items: [manualItem],
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ list }))
      .mockResolvedValueOnce(Response.json({ snapshot }))
      .mockResolvedValueOnce(Response.json({ list: { id: listId, name: list.name } }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await addRecipeToGroceryList(recipeId, listId)).toEqual({ id: listId, name: list.name });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      recipes: snapshot.recipes,
      selectedPantryItemIds: [pantryItemId],
      importedWeeklyPlanId: null,
    });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ ...snapshot, expectedRevision: 4 });
  });

  it("does not overwrite a list after a revision conflict", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ list }))
      .mockResolvedValueOnce(Response.json({ snapshot: {
        importedWeeklyPlanId: null,
        recipes: [...list.recipes, { recipeId, source: "MANUAL" }],
        items: [manualItem],
      } }))
      .mockResolvedValueOnce(Response.json({ code: "REVISION_CONFLICT" }, { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(addRecipeToGroceryList(recipeId, listId)).rejects.toMatchObject({
      code: "conflict",
    } satisfies Partial<GroceryHandoffError>);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not add a recipe that is already selected", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ list }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(addRecipeToGroceryList(existingRecipeId, listId)).rejects.toMatchObject({
      code: "already-added",
    } satisfies Partial<GroceryHandoffError>);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
