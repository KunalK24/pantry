import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import IngredientAvailabilityNote from "@/components/IngredientAvailabilityNote";
import type { IngredientAvailability } from "@pantry/shared/recipe";

const base: IngredientAvailability = {
  index: 0,
  name: "Flour",
  quantity: "3",
  unit: "cups",
  status: "partial",
  availableQuantity: "1",
  remainingQuantity: "2",
};

describe("ingredient availability note", () => {
  it("shows stock and remaining quantity for a partial ingredient", () => {
    expect(renderToStaticMarkup(<IngredientAvailabilityNote row={base} />))
      .toContain("In pantry: 1 cup · Need 2 cups more");
  });

  it("shows no amounts when the recipe gives none", () => {
    const loose = { ...base, quantity: null, unit: null, availableQuantity: null, remainingQuantity: null };
    expect(renderToStaticMarkup(<IngredientAvailabilityNote row={{ ...loose, status: "full" }} />)).toContain("On hand");
    expect(renderToStaticMarkup(<IngredientAvailabilityNote row={{ ...loose, status: "missing" }} />)).toContain("Not in your pantry");
  });

  it("says a staple is assumed, not measured", () => {
    const html = renderToStaticMarkup(<IngredientAvailabilityNote row={{ ...base, status: "full", availableQuantity: null, remainingQuantity: null, isAssumed: true }} />);
    expect(html).toContain("One of your staples, so assumed on hand");
    expect(html).not.toContain("In pantry");
  });

  it("asks for review when quantities cannot be compared", () => {
    expect(renderToStaticMarkup(<IngredientAvailabilityNote row={{ ...base, status: "unknown" }} />))
      .toContain("Pantry quantity or unit needs checking");
  });
});
