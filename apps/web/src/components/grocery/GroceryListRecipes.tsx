import { MAX_GROCERY_RECIPES, type GroceryPreview, type GroceryRecipe } from "@pantry/shared/grocery";
import Link from "next/link";

import { countRecipes } from "@/lib/grocery-draft-state";

type GroceryListRecipesProps = {
  listId: string;
  recipes: GroceryPreview["recipes"];
  occurrences: GroceryRecipe[];
  disabled: boolean;
  onChangeCount: (recipeId: string, manualCount: number) => void;
};

/** The recipes on a list, with how many batches of each to make. */
export default function GroceryListRecipes({ listId, recipes, occurrences, disabled, onChangeCount }: GroceryListRecipesProps) {
  const counts = countRecipes(occurrences);
  const manualCounts = countRecipes(occurrences.filter(({ source }) => source === "MANUAL"));

  return (
    <section aria-labelledby="selected-recipes-title" className="mt-5 border-t border-[#e8e9e1] pt-5">
      <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]" id="selected-recipes-title">
        Recipes added
      </h3>
      {recipes.length ? (
        <ul className="mt-3 space-y-2">
          {recipes.map((recipe) => {
            const manualCount = manualCounts.get(recipe.id) ?? 0;
            const plannedCount = (counts.get(recipe.id) ?? 1) - manualCount;
            return (
              <li className="rounded-xl bg-[#f5f7f1] px-3 py-2.5" key={recipe.id}>
                <Link className="block break-words rounded-sm text-sm font-semibold leading-5 text-[#294e3e] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={`/recipes/${recipe.id}?from=grocery-list&listId=${encodeURIComponent(listId)}`}>
                  {recipe.name}
                </Link>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#69766c]">Recipe batches</span>
                  <div className="flex items-center gap-1">
                    <button aria-label={`Remove one recipe batch of ${recipe.name}`} className="flex size-9 items-center justify-center rounded-lg border border-[#d8d3c8] text-lg font-bold text-[#35644f] hover:bg-white disabled:opacity-50" disabled={disabled || manualCount === 0} onClick={() => onChangeCount(recipe.id, manualCount - 1)} type="button">−</button>
                    <span aria-label={`${manualCount} recipe batches`} className="min-w-6 text-center text-sm font-bold text-[#24342b]">{manualCount}</span>
                    <button aria-label={`Add another recipe batch of ${recipe.name}`} className="flex size-9 items-center justify-center rounded-lg border border-[#d8d3c8] text-lg font-bold text-[#35644f] hover:bg-white disabled:opacity-50" disabled={disabled || occurrences.length >= MAX_GROCERY_RECIPES} onClick={() => onChangeCount(recipe.id, manualCount + 1)} type="button">+</button>
                  </div>
                </div>
                {plannedCount > 0 ? <p className="mt-1 text-xs text-[#69766c]">{plannedCount} planned {plannedCount === 1 ? "meal" : "meals"}{recipe.servings ? " scaled by planned servings when set" : "; each uses one full batch until a recipe yield is added"}.</p> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm leading-5 text-[#7b887e]">
          No recipes added to this list yet.
        </p>
      )}
    </section>
  );
}
