import { isObject, isStringList } from "./guards";

export const MAX_STAPLES = 100;
export const MAX_STAPLE_NAME = 100;

/** Something a person always has at home. Recipes count it as on hand without a pantry item. */
export type Staple = { id: string; name: string };

export type StaplesResponse = {
  staples: Staple[];
  /** Common staples this person has not added yet. */
  suggestions: string[];
};

/** Says how many ingredients count as on hand only because they are staples, or null for none. */
export function assumedStaplesText(count: number | undefined): string | null {
  return count ? `Assumes ${count} ${count === 1 ? "staple" : "staples"}` : null;
}

export function isStaplesResponse(value: unknown): value is StaplesResponse {
  return isObject(value) && Array.isArray(value.staples) &&
    value.staples.every((staple) => isObject(staple) && typeof staple.id === "string" && typeof staple.name === "string") &&
    isStringList(value.suggestions);
}
