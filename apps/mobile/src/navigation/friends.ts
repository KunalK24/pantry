import { router, type Href } from "expo-router";

/** The Friends side of the Recipes tab, with everyone's recipes or one friend's. The time makes each request count, even a repeated one. */
export function friendsRecipesHref(friendId?: string): Href {
  return { pathname: "/recipes", params: { friends: `${friendId ?? ""}:${Date.now()}` } };
}

/** Closes the screens on top and shows your own recipes in the Recipes tab: all of them, or only what friends can see. */
export function openMyRecipes(show: "all" | "shared") {
  router.dismissTo({ pathname: "/recipes", params: { mine: `${show}:${Date.now()}` } });
}

/** Closes the screens on top and shows friends' recipes in the Recipes tab. From a tab, navigate to the address instead: there is nothing to close. */
export function openFriendsRecipes(friendId?: string) {
  router.dismissTo(friendsRecipesHref(friendId));
}
