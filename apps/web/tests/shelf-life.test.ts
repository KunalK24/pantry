import { describe, expect, it } from "vitest";

import { estimateUseBy, shelfLifeDays } from "@pantry/shared/shelf-life";

describe("shelfLifeDays", () => {
  it.each([
    ["Chicken Breast", 2],
    ["Ground Beef", 2],
    ["Beef Chuck", 3],
    ["Salmon Fillet", 2],
    ["Eggs", 21],
    ["Milk", 7],
    ["Cream Cheese", 7],
    ["Butter", 30],
    ["Baby Spinach", 5],
    ["Strawberries", 3],
    ["Green Onions", 7],
    ["Yellow Onion", 30],
    ["Sourdough Bread", 5],
    ["Frozen Peas", 90],
  ])("estimates %s at %i days", (name, days) => {
    expect(shelfLifeDays({ name })).toBe(days);
  });

  it.each(["Rice", "Olive Oil", "Chicken Broth", "Garlic Powder", "Dried Mushrooms", "Canned Tuna", "Lime Juice", "Ghee", "Mystery Item", ""])(
    "does not guess for %s", (name) => {
      expect(shelfLifeDays({ name })).toBeNull();
    },
  );

  it("does not guess for sealed cans and jars", () => {
    expect(shelfLifeDays({ name: "Tuna", unit: "cans" })).toBeNull();
    expect(shelfLifeDays({ name: "Tuna", unit: "lb" })).toBe(2);
  });

  it("gives fresh food longer in the freezer, but still none to shelf-stable food", () => {
    expect(shelfLifeDays({ name: "Chicken Breast", location: "Freezer" })).toBe(90);
    expect(shelfLifeDays({ name: "Rice", location: "Freezer" })).toBeNull();
  });
});

describe("estimateUseBy", () => {
  it("counts calendar days across a year end", () => {
    expect(estimateUseBy({ name: "Milk" }, "2026-12-29")).toBe("2027-01-05");
  });

  it("is empty without an estimate", () => {
    expect(estimateUseBy({ name: "Rice" }, "2026-12-29")).toBe("");
  });
});
