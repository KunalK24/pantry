const GUIDE_COMPLETE_PREFIX = "pantry.first-use-guide.complete.";
/** Set in session storage until the guide is finished or skipped. */
export const GUIDE_ACTIVE_KEY = "pantry.first-use-guide.active";

export function isGuideActive(): boolean {
  if (new URLSearchParams(window.location.search).has("guide")) {
    return true;
  }
  try {
    return window.sessionStorage.getItem(GUIDE_ACTIVE_KEY) === "true";
  } catch {
    return false;
  }
}

export function postAuthDestination(payload: unknown, forceGuide = false) {
  if (forceGuide) {
    return "/recipes?guide=1";
  }

  const userId =
    typeof payload === "object" &&
    payload !== null &&
    "user" in payload &&
    typeof payload.user === "object" &&
    payload.user !== null &&
    "id" in payload.user &&
    typeof payload.user.id === "string"
      ? payload.user.id
      : null;

  if (!userId) {
    return "/recipes?guide=1";
  }

  try {
    if (window.localStorage.getItem(`${GUIDE_COMPLETE_PREFIX}${userId}`) === "true") {
      return "/";
    }
  } catch {
    // The guide remains available when browser storage is disabled.
  }

  return "/recipes?guide=1";
}

export function markGuideComplete(userId: string) {
  try {
    window.localStorage.setItem(`${GUIDE_COMPLETE_PREFIX}${userId}`, "true");
  } catch {
    // Finishing the guide should still work when browser storage is disabled.
  }
}
