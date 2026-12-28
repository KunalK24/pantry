import { isNullableString, isObject } from "./guards";

export const MAX_NAME_LENGTH = 60;

/** The signed-in person's own account. */
export type AccountUser = {
  id: string;
  email: string;
  /** Null for accounts created before sign-up asked for a name. */
  name: string | null;
  /** Changes whenever the photo does. Null without a photo. */
  photoVersion: string | null;
};

/** Trims a typed name and removes line breaks and hidden characters that reorder text. */
export function cleanAccountName(name: string): string {
  return name.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/gu, " ").trim();
}

/** Expects a cleaned name. It needs a letter or number so that it is never blank on screen. */
export function isAccountName(name: string): boolean {
  return name.length <= MAX_NAME_LENGTH && /[\p{L}\p{N}]/u.test(name);
}

/** What is wrong with a typed name, or null when it can be saved. */
export function accountNameError(name: string): string | null {
  const cleaned = cleanAccountName(name);
  if (isAccountName(cleaned)) return null;
  return cleaned.length > MAX_NAME_LENGTH ? `Use a name of up to ${MAX_NAME_LENGTH} characters.` : "Enter your name.";
}

/** Stands in for a missing photo. */
export function accountInitial({ name, email }: Pick<AccountUser, "email" | "name">): string {
  return (Array.from(name || email)[0] ?? "").toUpperCase();
}

/** The versioned address never changes, so it can be cached for good. */
export function accountPhotoPath(photoVersion: string | null): `/${string}` | null {
  return photoVersion ? `/api/account/photo?v=${encodeURIComponent(photoVersion)}` : null;
}

export function isAccountUser(value: unknown): value is AccountUser {
  return isObject(value) && typeof value.id === "string" && typeof value.email === "string" &&
    isNullableString(value.name) && isNullableString(value.photoVersion);
}

export function isAccountResponse(value: unknown): value is { user: AccountUser } {
  return isObject(value) && isAccountUser(value.user);
}
