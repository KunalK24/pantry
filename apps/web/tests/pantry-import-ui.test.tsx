import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import ExtractionPantryDialog from "@/components/ExtractionPantryDialog";
import PantryItemForm from "@/components/PantryItemForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

describe("pantry import UI", () => {
  it("offers suggested names and units, quantity shortcuts, and consecutive entry", () => {
    const markup = renderToStaticMarkup(<PantryItemForm />);
    expect(markup).toContain('list="pantry-name-suggestions"');
    expect(markup).toContain('<option value="__custom__">Custom…</option>');
    expect(markup).toContain('aria-label="Increase quantity by one"');
    expect(markup).toContain("Save &amp; add another");
  });

  it("offers an image-only upload with a review action before any items can be saved", () => {
    const markup = renderToStaticMarkup(
      <ExtractionPantryDialog onPantryItemsCreated={() => undefined} />,
    );

    expect(markup).toContain("Import from image");
    expect(markup).toContain('<dialog');
    expect(markup).toContain('aria-labelledby="pantry-import-title"');
    expect(markup).toContain('type="file"');
    expect(markup).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(markup).toContain("up to 20 MiB");
    expect(markup).not.toContain('type="url"');
    expect(markup).not.toContain("<textarea");
    expect(markup).not.toContain("Save selected items");
  });
});
