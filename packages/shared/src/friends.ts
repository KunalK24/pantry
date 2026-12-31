import { isCount, isNullableString, isObject } from "./guards";
import { isIngredientAvailabilityResponse, isRecipeDetail, isRecipeSummary, type IngredientAvailabilityResponse, type RecipeDetail, type RecipeSummary } from "./recipe";

/** What one person sees of a friend. It never includes their email address. */
export type Friend = {
  id: string;
  name: string;
  /** Changes whenever the photo does. Null without a photo. */
  photoVersion: string | null;
};

export type FriendsResponse = {
  /** `recipeCount` counts the recipes each friend is showing. */
  friends: (Friend & { recipeCount: number })[];
  blocked: { id: string; name: string }[];
  /** Your own recipes that friends can see. */
  sharedCount: number;
};

export type FriendRecipeSummary = RecipeSummary & { owner: Friend; isNew: boolean };
export type FriendRecipePage = { recipes: FriendRecipeSummary[]; nextCursor: string | null; total: number };

export type FriendRecipeDetail = RecipeDetail & {
  owner: Friend;
  /** Checked against the viewer's own pantry. */
  availability: IngredientAvailabilityResponse;
  /** The viewer's own copy, once they have saved one. */
  savedRecipeId: string | null;
};

export type FriendInviteLink = { url: string; expiresAt: string };

export type FriendInvitePreview = {
  /** `photo` is a data address, so the invite page needs no access to the inviter's account. */
  inviter: { name: string; photo: string | null };
  /** "signed-out" people must sign in first. Only a "ready" invite can be accepted. */
  state: "ready" | "signed-out" | "own" | "already-friends";
};

export const reportReasons = [
  { value: "hate", label: "Hate, threats or bullying" },
  { value: "sexual", label: "Sexual content" },
  { value: "intimate", label: "Intimate photo shared without consent" },
  { value: "child-safety", label: "Child safety" },
  { value: "harmful", label: "Something else offensive or harmful" },
  { value: "copied", label: "Copied without permission" },
  { value: "other", label: "Spam or something else" },
] as const;
export type ReportReason = (typeof reportReasons)[number]["value"];
/** Reports that can’t wait: these have legal deadlines. */
export const urgentReportReasons: ReadonlySet<string> = new Set<ReportReason>(["child-safety", "intimate"]);
export const MAX_REPORT_DETAILS = 1000;

const INVITE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && INVITE_TOKEN.test(value);
}

const INVITE_LINK = /friends\/invite(?:#|%23|\?token=)([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/u;
/** Finds the invite in a scanned code, a pasted link, or a whole pasted message. */
export function readInviteToken(text: string): string | null {
  return INVITE_LINK.exec(text)?.[1] ?? null;
}

/** The versioned address never changes, so it can be cached for good. */
export function friendPhotoPath({ id, photoVersion }: Friend): `/${string}` | null {
  return photoVersion ? `/api/friends/${encodeURIComponent(id)}/photo?v=${encodeURIComponent(photoVersion)}` : null;
}

/** The site a recipe came from, such as "example.com". Null for anything that is not a web address. */
export function recipeSourceName(sourceUrl: string | null | undefined): string | null {
  if (!sourceUrl) return null;
  // React Native's URL is incomplete, so the host is read directly.
  const host = /^https?:\/\/(?:[^/?#@]*@)?([^/?#:@]+)/iu.exec(sourceUrl)?.[1];
  return host ? host.toLowerCase().replace(/^www\./u, "") : null;
}

function isFriend(value: unknown): value is Friend {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string" && isNullableString(value.photoVersion);
}

export function isFriendsResponse(value: unknown): value is FriendsResponse {
  return isObject(value) && Array.isArray(value.friends) &&
    value.friends.every((friend) => isObject(friend) && isCount(friend.recipeCount) && isFriend(friend)) &&
    Array.isArray(value.blocked) && value.blocked.every((person) =>
      isObject(person) && typeof person.id === "string" && typeof person.name === "string") &&
    isCount(value.sharedCount);
}

export function isFriendRecipeSummary(value: unknown): value is FriendRecipeSummary {
  return isObject(value) && isFriend(value.owner) && typeof value.isNew === "boolean" && isRecipeSummary(value);
}

export function isFriendRecipePage(value: unknown): value is FriendRecipePage {
  return isObject(value) && Array.isArray(value.recipes) && value.recipes.every(isFriendRecipeSummary) &&
    isNullableString(value.nextCursor) && isCount(value.total);
}

export function isFriendRecipeDetail(value: unknown): value is FriendRecipeDetail {
  return isObject(value) && isFriend(value.owner) && isIngredientAvailabilityResponse(value.availability) &&
    isNullableString(value.savedRecipeId) && isRecipeDetail(value);
}

export function isFriendInviteLink(value: unknown): value is FriendInviteLink {
  return isObject(value) && typeof value.url === "string" && typeof value.expiresAt === "string";
}

export function isFriendInvitePreview(value: unknown): value is FriendInvitePreview {
  return isObject(value) && isObject(value.inviter) && typeof value.inviter.name === "string" && isNullableString(value.inviter.photo) &&
    ["ready", "signed-out", "own", "already-friends"].some((state) => state === value.state);
}

export function isAcceptedInvite(value: unknown): value is { friend: Friend } {
  return isObject(value) && isFriend(value.friend);
}

export function isSavedFriendRecipe(value: unknown): value is { recipeId: string } {
  return isObject(value) && typeof value.recipeId === "string";
}

export function isSharedRecipesResponse(value: unknown): value is { sharedCount: number } {
  return isObject(value) && isCount(value.sharedCount);
}
