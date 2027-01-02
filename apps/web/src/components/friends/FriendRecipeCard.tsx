import type { FriendRecipeSummary } from "@pantry/shared/friends";
import { recipeImagePath } from "@pantry/shared/recipe";

import RecipeCard from "@/components/RecipeCard";

/** A friend's recipe in a grid. `showOwner` is off when the grid is one friend's. `fromHome` makes its back link return there. */
export default function FriendRecipeCard({ recipe, showOwner = true, showNew = false, fromHome = false }: { recipe: FriendRecipeSummary; showOwner?: boolean; showNew?: boolean; fromHome?: boolean }) {
  const { available, total, isReady } = recipe.availability;
  const from = [showOwner ? `Shared by ${recipe.owner.name}` : null, showNew && recipe.isNew ? "New" : null].filter(Boolean).join(" · ");
  return (
    <RecipeCard
      assumed={recipe.availability.assumed}
      availability={isReady ? "Ready to cook" : total ? `${available}/${total} on hand` : null}
      compact
      from={from || undefined}
      href={`/friends/recipes/${recipe.id}${fromHome ? "?from=home" : ""}`}
      id={recipe.id}
      imageUrl={recipeImagePath(recipe, "thumb")}
      isReady={isReady}
      name={recipe.name}
      timeMinutes={recipe.timeMinutes}
    />
  );
}
