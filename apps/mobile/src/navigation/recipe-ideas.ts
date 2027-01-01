import type { Href } from "expo-router";

/** The Ideas side of the Recipes tab. The time makes each request count, even a repeated one. */
export function recipeIdeasHref(): Href {
  return { pathname: "/recipes", params: { ideas: String(Date.now()) } };
}
