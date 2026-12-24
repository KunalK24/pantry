import { MAX_GROCERY_RECIPES, type GroceryPreview, type GroceryRecipe } from "@pantry/shared/grocery";
import Link from "next/link";
import { useId, useState } from "react";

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
  const contentId = useId();
  // Below the large layout the recipes fold away, so the list items come first on a phone.
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section aria-label="Recipes added" className="mt-4 border-t border-[#e8e9e1] pt-2 lg:mt-5 lg:pt-5">
      <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]" id="selected-recipes-title">
        <button
          aria-controls={contentId}
          aria-expanded={isOpen}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] lg:hidden"
          onClick={() => setIsOpen((current) => !current)}
          type="button"
        >
          <span>Recipes added</span>
          <span className="flex items-center gap-2 normal-case tracking-normal">
            <span className="text-[#7f8d81]">{recipes.length}</span>
            <svg aria-hidden="true" className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </button>
        <span className="hidden lg:inline">Recipes added</span>
      </h3>
      <div className={`${isOpen ? "pb-2" : "hidden"} lg:block lg:pb-0`} id={contentId}>
        {recipes.length ? (
          <ul className="mt-1 space-y-2 lg:mt-3">
            {recipes.map((recipe) => {
              const manualCount = manualCounts.get(recipe.id) ?? 0;
              const totalCount = counts.get(recipe.id) ?? 1;
              const plannedCount = totalCount - manualCount;
              return (
                <li className="rounded-xl bg-[#f5f7f1] px-3 py-2.5" key={recipe.id}>
                  <Link className="block break-words rounded-sm text-sm font-semibold leading-5 text-[#294e3e] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={`/recipes/${recipe.id}?from=grocery-list&listId=${encodeURIComponent(listId)}`}>
                    {recipe.name}
                  </Link>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#69766c]">Recipe batches</span>
                    <div className="flex items-center gap-1">
                      <button aria-label={`Remove one recipe batch of ${recipe.name}`} className="flex size-9 items-center justify-center rounded-lg border border-[#d8d3c8] text-lg font-bold text-[#35644f] hover:bg-white disabled:opacity-50" disabled={disabled || manualCount === 0} onClick={() => onChangeCount(recipe.id, manualCount - 1)} type="button">−</button>
                      <span aria-label={`${totalCount} recipe ${totalCount === 1 ? "batch" : "batches"}`} className="min-w-6 text-center text-sm font-bold text-[#24342b]">{totalCount}</span>
                      <button aria-label={`Add another recipe batch of ${recipe.name}`} className="flex size-9 items-center justify-center rounded-lg border border-[#d8d3c8] text-lg font-bold text-[#35644f] hover:bg-white disabled:opacity-50" disabled={disabled || occurrences.length >= MAX_GROCERY_RECIPES} onClick={() => onChangeCount(recipe.id, manualCount + 1)} type="button">+</button>
                    </div>
                  </div>
                  {plannedCount > 0 ? (
                    <p className="mt-1 text-xs text-[#69766c]">
                      {manualCount > 0 ? `${plannedCount} from your meal plan, ${manualCount} added here` : "From your meal plan"}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-1 text-sm leading-5 text-[#7b887e] lg:mt-3">
            No recipes added to this list yet.
          </p>
        )}
      </div>
    </section>
  );
}
