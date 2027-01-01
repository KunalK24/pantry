import type { RecipeSummary } from "@pantry/shared/recipe";

import RecipeCard from "@/components/RecipeCard";

/** A recipe from Pantry's collection. `fromHome` says whose idea it is, and makes its back link return there. */
export default function BankRecipeCard({ recipe, fromHome = false }: { recipe: RecipeSummary; fromHome?: boolean }) {
  const { available, total, isReady, assumed } = recipe.availability;
  return (
    <RecipeCard
      assumed={assumed}
      availability={isReady ? "Ready to cook" : total ? `${available}/${total} on hand` : null}
      compact
      from={fromHome ? "Recipe idea" : undefined}
      href={`/recipe-ideas/${recipe.id}${fromHome ? "?from=home" : ""}`}
      id={recipe.id}
      imageUrl={null}
      isReady={isReady}
      name={recipe.name}
      timeMinutes={recipe.timeMinutes}
    />
  );
}
