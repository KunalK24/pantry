/**
 * The facts the privacy, terms and support pages need from Pantry's owner.
 *
 * Until every one is filled in, production answers those pages with "not found" and hides
 * links to them, so an unfinished draft cannot go live. Development shows each gap in yellow.
 */
export type LegalDetails = {
  /** The person or company that runs Pantry, as it should appear to the public. */
  operatorName: string | null;
  supportEmail: string | null;
  /** The country or state whose law applies to the terms, such as "the State of New York". */
  governingLaw: string | null;
  /** The date shown on the privacy policy and terms, such as "January 10, 2027". */
  effectiveDate: string | null;
  /**
   * Set to true once billing is on for the Gemini API project. The privacy policy says Google does not
   * use imports to improve its products, which is only true of Google's paid service.
   */
  isGeminiPaidPlan: boolean;
};

export const legalDetails: LegalDetails = {
  operatorName: "Kunal Dilip Kathuria",
  supportEmail: null,
  governingLaw: "the State of California",
  effectiveDate: null,
  isGeminiPaidPlan: true,
};

export function isLegalReady(details: LegalDetails) {
  return Boolean(
    details.operatorName && details.supportEmail && details.governingLaw && details.effectiveDate && details.isGeminiPaidPlan,
  );
}

export function canShowLegalPages(details: LegalDetails = legalDetails, environment = process.env.NODE_ENV) {
  return environment !== "production" || isLegalReady(details);
}

export const legalLinks = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/support", label: "Support" },
] as const;
