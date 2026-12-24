import assert from "node:assert/strict";
import { test } from "node:test";

import { aisleFor, groupByAisle } from "../../../packages/shared/src/aisle.ts";

test("groups common grocery names by store section", () => {
  const cases: [string, string][] = [
    ["Carrots", "Produce"], ["Cherry tomatoes", "Produce"], ["Eggplant", "Produce"], ["Fresh basil", "Produce"],
    ["Eggs", "Dairy & eggs"], ["Greek yogurt", "Dairy & eggs"], ["Buttermilk", "Dairy & eggs"],
    ["Chicken thighs", "Meat & fish"], ["Bacon", "Meat & fish"],
    ["Sourdough bread", "Bakery"], ["Hamburger buns", "Bakery"],
    ["Peanut butter", "Pantry staples"], ["Rolled oats", "Pantry staples"], ["Olive oil", "Pantry staples"],
    ["Ground cumin", "Spices & baking"], ["Black pepper", "Spices & baking"], ["Flour", "Spices & baking"],
    ["Frozen peas", "Frozen"], ["Vanilla ice cream", "Frozen"],
    ["Green tea", "Drinks"], ["Coffee beans", "Drinks"], ["Black beans", "Pantry staples"], ["Paper towels", "Other"],
    ["Onion Powder", "Spices & baking"], ["Pepper", "Spices & baking"], ["Serrano Pepper", "Produce"], ["Red Bell Pepper", "Produce"],
    ["Hot Sauce", "Pantry staples"], ["Red Wine Vinegar", "Pantry staples"], ["Chipotle Peppers In Adobo", "Pantry staples"],
    ["Lime Juice", "Produce"], ["Orange Juice", "Drinks"], ["Green Beans", "Produce"], ["Flour Tortillas", "Bakery"],
    ["Pepper Jack", "Dairy & eggs"], ["Flat-Cut Beef Brisket", "Meat & fish"], ["Panko", "Pantry staples"],
  ];
  for (const [name, aisle] of cases) assert.equal(aisleFor(name), aisle, name);
});

test("lists sections in store order and items by name", () => {
  const groups = groupByAisle(["Rice", "Milk", "Onion", "Carrots"].map((name) => ({ name })));
  assert.deepEqual(groups.map(({ title, items }) => [title, items.map(({ name }) => name)]),
    [["Produce", ["Carrots", "Onion"]], ["Dairy & eggs", ["Milk"]], ["Pantry staples", ["Rice"]]]);
});
