import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import GroceryTransferDialog from "@/components/GroceryTransferDialog";

describe("pantry transfer review", () => {
  it("keeps each item name and checkbox inside its review card", () => {
    const markup = renderToStaticMarkup(
      <GroceryTransferDialog
        busy={false}
        error={null}
        items={[{ lineKey: "lime", purchaseInstanceId: "purchase-1", name: "Limes", quantity: "4", unit: "each" }]}
        onClose={() => {}}
        onSubmit={async () => {}}
      />,
    );

    const card = markup.match(/<fieldset[^>]*>([\s\S]*?)<\/fieldset>/)?.[1];
    expect(card).toBeDefined();
    expect(card).toMatch(/<label[^>]*>\s*<input[^>]*type="checkbox"[^>]*>\s*<span[^>]*>Limes<\/span>/);
    expect(card).not.toContain("Add as");
  });

  it("keeps filling amounts from a photo as a closed, optional extra", () => {
    const markup = renderToStaticMarkup(
      <GroceryTransferDialog
        busy={false}
        error={null}
        items={[{ lineKey: "lime", purchaseInstanceId: "purchase-1", name: "Limes", quantity: "4", unit: "" }]}
        onClose={() => {}}
        onSubmit={async () => {}}
      />,
    );

    expect(markup).toMatch(/<button[^>]*aria-expanded="false"[^>]*>Use a photo<\/button>/);
    expect(markup).not.toContain("Choose a photo");
  });

  it("requires a quantity but not a unit, so counted items can be transferred", () => {
    const markup = renderToStaticMarkup(
      <GroceryTransferDialog
        busy={false}
        error={null}
        items={[{ lineKey: "onion", purchaseInstanceId: "purchase-1", name: "Onion", quantity: "2", unit: "" }]}
        onClose={() => {}}
        onSubmit={async () => {}}
      />,
    );

    expect(markup.match(/Quantity\s*<input[^>]*>/)?.[0]).toContain("required");
    expect(markup.match(/Unit\s*<input[^>]*>/)?.[0]).not.toContain("required");
  });

  it("starts fresh food with an estimated date and leaves food that keeps blank", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 29, 12) });
    const markup = renderToStaticMarkup(
      <GroceryTransferDialog
        busy={false}
        error={null}
        items={[
          { lineKey: "milk", purchaseInstanceId: "purchase-1", name: "Milk", quantity: "1", unit: "l" },
          { lineKey: "rice", purchaseInstanceId: "purchase-2", name: "Rice", quantity: "1", unit: "kg" },
        ]}
        onClose={() => {}}
        onSubmit={async () => {}}
      />,
    );
    vi.useRealTimers();

    expect(markup.match(/<input[^>]*id="grocery-expires-on-milk"[^>]*>/)?.[0]).toContain('value="2027-01-05"');
    expect(markup.match(/<input[^>]*id="grocery-expires-on-rice"[^>]*>/)?.[0]).toContain('value=""');
    expect(markup.match(/Estimated\./g)).toHaveLength(1);
  });
});
