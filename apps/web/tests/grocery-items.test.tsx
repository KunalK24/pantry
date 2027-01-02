import type { GroceryItem } from "@pantry/shared/grocery";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import GroceryItems from "@/components/grocery/GroceryItems";

type Props = ComponentProps<typeof GroceryItems>;

const item = (name: string, state: Partial<GroceryItem> = {}): GroceryItem => ({
  lineKey: `custom:${name}`, name, baseQuantity: "2", baseUnit: "", quantityOverride: null, unitOverride: null,
  checked: false, dismissed: false, pantryItemId: null, purchaseInstanceId: `purchase-${name}`, transferred: false, ...state,
});

const render = (...items: GroceryItem[]) => renderWithSaved(items, items);

function renderWithSaved(items: GroceryItem[], saved: GroceryItem[], more: object = {}) {
  const editor = {
    draft: { importedWeeklyPlanId: null, recipes: [], pantryItemIds: [], items },
    preview: { lines: [], recipes: [] },
    list: { id: "list", name: "Weekly", items: saved },
    saveState: "saved", busy: null, ...more,
  } as unknown as Props["editor"];
  const trip = { isTransferOpen: false, message: null, tripError: null } as unknown as Props["trip"];
  return renderToStaticMarkup(<GroceryItems disabled={false} editor={editor} onAddItem={() => {}} onReload={() => {}} trip={trip} />);
}

const hasReset = (html: string) => />Reset<\/button>/.test(html);

describe("clearing a grocery list", () => {
  it("is offered only when there is something to clear", () => {
    expect(render(item("Limes"))).toContain("Clear list</button>");
    expect(render()).not.toContain("Clear list</button>");
  });

  it("offers Undo afterwards", () => {
    expect(render()).not.toContain("Undo</button>");
    expect(renderWithSaved([], [], { canUndoClear: true })).toContain("Undo</button>");
  });
});

describe("moving a grocery list to the pantry", () => {
  it("offers the purchased items before the list is finished", () => {
    const html = render(item("Limes", { checked: true }), item("Rice"));
    expect(html).toContain("Add to pantry</button>");
    expect(hasReset(html)).toBe(false);
  });

  it("offers them as soon as an item is ticked, before the tick is saved", () => {
    const html = renderWithSaved([item("Limes", { checked: true }), item("Rice")], [item("Limes"), item("Rice")]);
    expect(html).toContain("Add to pantry</button>");
  });

  it("has nothing to offer until something is purchased", () => {
    expect(render(item("Limes"), item("Rice"))).not.toContain("to pantry</button>");
  });

  it("leaves out items already moved, and lets an unfinished trip be reset", () => {
    const html = render(item("Limes", { checked: true, transferred: true }), item("Rice"));
    expect(html).not.toContain("to pantry</button>");
    expect(hasReset(html)).toBe(true);
  });

  it("still offers both once everything is purchased", () => {
    const html = render(item("Limes", { checked: true }), item("Rice", { checked: true }));
    expect(html).toContain("Add to pantry</button>");
    expect(hasReset(html)).toBe(true);
  });

  it("saves changes without a Save button", () => {
    const html = render(item("Limes"));
    expect(html).not.toContain("Save list");
    expect(html).toContain("Changes save automatically.");
  });
});
