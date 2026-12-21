import { router } from "expo-router";

/** Leaves a recipe screen: back to wherever it was opened from, or to the recipe list when there is no history. */
export function leaveRecipeScreen() {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: "/pantry", params: { view: "recipes" } });
}
