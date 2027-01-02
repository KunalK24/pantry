import assert from "node:assert/strict";
import { test } from "node:test";

import { findBankIngredient, ingredientBank, suggestIngredients } from "../../../packages/shared/src/ingredient-bank.ts";

const names = (typed: string, pantry: string[] = []) => suggestIngredients(typed, pantry, 7).map(({ name }) => name);

test("every name in the bank finds its own food", () => {
  for (const food of ingredientBank) {
    for (const name of [food.name, ...food.otherNames]) assert.equal(findBankIngredient(name), food, name);
  }
});

test("offers plain foods before their kinds", () => {
  assert.equal(names("milk")[0], "Milk");
  assert.equal(names("garlic")[0], "Garlic");
  assert.ok(names("on").indexOf("Onions") < names("on").indexOf("Red Onions"));
});

test("finds foods by plural, accent, word order and other names", () => {
  assert.deepEqual(names("red onion"), ["Red Onions"]);
  assert.deepEqual(names("jalapeno"), ["Jalapeños"]);
  assert.equal(names("oil olive")[0], "Olive Oil");
  assert.deepEqual(suggestIngredients("garbanzo", [], 7), [{ name: "Chickpeas", matchedName: "garbanzo beans", isInPantry: false }]);
});

test("marks what is in the pantry and offers its unknown names", () => {
  assert.equal(suggestIngredients("green onion", ["Scallions"], 7)[0].isInPantry, true);
  assert.equal(suggestIngredients("milk", ["Scallions"], 7)[0].isInPantry, false);
  assert.ok(names("trader", ["Trader Joe's Chili Crisp"]).includes("Trader Joe's Chili Crisp"));
});

test("offers nothing for an empty or unknown name, and respects the limit", () => {
  assert.deepEqual(names("  "), []);
  assert.deepEqual(names("xyzzy"), []);
  assert.equal(suggestIngredients("c", [], 3).length, 3);
});

test("knows where common foods are kept", () => {
  assert.equal(findBankIngredient("egg")?.location, "Fridge");
  assert.equal(findBankIngredient("frozen peas")?.location, "Freezer");
  assert.equal(findBankIngredient("RICE")?.location, "Pantry");
  assert.equal(findBankIngredient("butt"), null);
});
