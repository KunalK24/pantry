import { router } from "expo-router";

/** Leaves a recipe screen: back to wherever it was opened from, or to the recipe list when there is no history. */
export function leaveRecipeScreen() {
  if (router.canGoBack()) router.back();
  else router.replace("/recipes");
}

/** Leaves a friends screen. An invite can be opened from a link, with nothing behind it. */
export function leaveFriendsScreen() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}
