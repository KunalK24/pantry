import { isCount, isNullableString, isObject, isStringList } from "./guards";

export const pantryLocations = ["Fridge", "Pantry", "Cupboard", "Freezer", "Spice Cabinet"] as const;
export type PantryLocation = (typeof pantryLocations)[number];

export type PantryItem = {
  id: string;
  name: string;
  normalizedName?: string;
  quantity: string | null;
  unit: string | null;
  brand: string | null;
  modifiers: string[];
  packageQuantity: string | null;
  packageUnit: string | null;
  location: string | null;
  /** Calendar date, YYYY-MM-DD. */
  expiresOn: string | null;
  updatedAt?: string;
};

/** Counts cover the whole pantry, whatever filters the page uses. */
export type PantryCounts = {
  total: number;
  expired: number;
  expiringSoon: number;
  byLocation: Record<string, number>;
};

export type PantryPage = {
  items: PantryItem[];
  nextCursor: string | null;
  counts: PantryCounts;
  /** Items matching the filters in each location, across every page. No location is "". */
  matchesByLocation: Record<string, number>;
};

export function isPantryItem(value: unknown): value is PantryItem {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" &&
    (value.normalizedName === undefined || typeof value.normalizedName === "string") &&
    isNullableString(value.quantity) && isNullableString(value.unit) && isNullableString(value.brand) &&
    isStringList(value.modifiers) && isNullableString(value.packageQuantity) && isNullableString(value.packageUnit) &&
    isNullableString(value.location) && isNullableString(value.expiresOn) &&
    (value.updatedAt === undefined || typeof value.updatedAt === "string");
}

export function isPantryResponse(value: unknown): value is { items: PantryItem[] } {
  return isObject(value) && Array.isArray(value.items) && value.items.every(isPantryItem);
}

function isCountByName(value: unknown): value is Record<string, number> {
  return isObject(value) && Object.values(value).every(isCount);
}

export function isPantryPage(value: unknown): value is PantryPage {
  return isObject(value) && isNullableString(value.nextCursor) &&
    isObject(value.counts) && isCount(value.counts.total) && isCount(value.counts.expired) &&
    isCount(value.counts.expiringSoon) && isCountByName(value.counts.byLocation) &&
    isCountByName(value.matchesByLocation) && isPantryResponse(value);
}
