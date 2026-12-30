import { receiptText } from "@pantry/shared/receipt";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import ReceiptScanDialog from "@/components/ReceiptScanDialog";

describe("receipt scan UI", () => {
  const markup = renderToStaticMarkup(<ReceiptScanDialog onClose={() => undefined} onSaved={() => undefined} />);

  it("explains how to photograph a receipt and where the photo goes", () => {
    expect(markup).toContain("Scan a receipt");
    expect(markup).toContain(receiptText.intro);
    expect(markup).toContain("Google Gemini");
    expect(markup).toContain('type="file"');
  });

  it("offers nothing to read or save before a photo is chosen", () => {
    expect(markup).not.toContain(receiptText.read);
    expect(markup).not.toContain("to pantry</button>");
  });
});
