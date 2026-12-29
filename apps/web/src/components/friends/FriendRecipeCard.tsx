import type { FriendRecipeSummary } from "@pantry/shared/friends";
import { recipeImagePath } from "@pantry/shared/recipe";

import RecipeCard from "@/components/RecipeCard";

/** A friend's recipe in a grid. `showOwner` is off on that friend's own page. */
export default function FriendRecipeCard({ recipe, showOwner = true, showNew = false }: { recipe: FriendRecipeSummary; showOwner?: boolean; showNew?: boolean }) {
  const { available, total, isReady } = recipe.availability;
  const from = [showOwner ? `From ${recipe.owner.name}` : null, showNew && recipe.isNew ? "New" : null].filter(Boolean).join(" · ");
  return (
    <RecipeCard
      availability={isReady ? "Ready to cook" : total ? `${available}/${total} on hand` : null}
      compact
      from={from || undefined}
      href={`/friends/recipes/${recipe.id}`}
      id={recipe.id}
      imageUrl={recipeImagePath(recipe, "thumb")}
      isReady={isReady}
      name={recipe.name}
      timeMinutes={recipe.timeMinutes}
    />
  );
}
