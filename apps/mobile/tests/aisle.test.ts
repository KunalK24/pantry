import assert from "node:assert/strict";
import { test } from "node:test";

import { aisleFor } from "../../../packages/shared/src/aisle.ts";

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
  ];
  for (const [name, aisle] of cases) assert.equal(aisleFor(name), aisle, name);
});
