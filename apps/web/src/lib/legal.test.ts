import { describe, expect, it } from "vitest";

import { canShowLegalPages, isLegalReady, type LegalDetails } from "./legal";

const complete: LegalDetails = {
  operatorName: "Example Kitchen",
  supportEmail: "help@example.com",
  governingLaw: "Example State",
  effectiveDate: "January 1, 2027",
  isGeminiPaidPlan: true,
};

describe("legal pages", () => {
  it("go live once every detail is filled in", () => {
    expect(isLegalReady(complete)).toBe(true);
    expect(canShowLegalPages(complete, "production")).toBe(true);
  });

  it.each([
    { operatorName: null },
    { supportEmail: null },
    { governingLaw: null },
    { effectiveDate: null },
    { isGeminiPaidPlan: false },
  ])("stay hidden in production while something is missing: %o", (gap) => {
    const details = { ...complete, ...gap };
    expect(canShowLegalPages(details, "production")).toBe(false);
    expect(canShowLegalPages(details, "development")).toBe(true);
  });
});
