import { MAX_GROCERY_RECIPES, type GroceryPreview, type GroceryRecipe } from "@pantry/shared/grocery";
import Link from "next/link";
import { useId, useState } from "react";

import { Plank } from "@/components/Shelf";
import { countRecipes } from "@/lib/grocery-draft-state";

type GroceryListRecipesProps = {
  listId: string;
  recipes: GroceryPreview["recipes"];
  occurrences: GroceryRecipe[];
  disabled: boolean;
  onChangeCount: (recipeId: string, manualCount: number) => void;
};

const stepButton = "flex size-11 items-center justify-center rounded-full text-lg font-bold text-[#1d4435] transition-colors hover:bg-[#e4ede5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-40 lg:size-7";

/** The recipes on a list, beside it, with how many batches of each to make. */
export default function GroceryListRecipes({ listId, recipes, occurrences, disabled, onChangeCount }: GroceryListRecipesProps) {
  const counts = countRecipes(occurrences);
  const manualCounts = countRecipes(occurrences.filter(({ source }) => source === "MANUAL"));
  const contentId = useId();
  // Below the large layout the recipes fold away, so the list items come first on a phone.
  const [isOpen, setIsOpen] = useState(false);

  if (!recipes.length) {
    return null;
  }

  // Beside many lists a long card gives up height and scrolls, but not below 14rem. Three recipes or fewer can be shorter
  // than that, so the card keeps to their height and ends at the shelf.
  const height = recipes.length > 3 ? "lg:min-h-56" : "lg:shrink-0";
  const count = `${recipes.length} ${recipes.length === 1 ? "recipe" : "recipes"}`;

  return (
    <section aria-label="Recipes on this list" className={`overflow-hidden rounded-[1.75rem] bg-[#a04d38] text-white lg:flex lg:flex-col ${height}`}>
      <h2 className="[font-family:Georgia,serif] text-xl font-bold leading-tight tracking-[-0.02em]">
        <button
          aria-controls={contentId}
          aria-expanded={isOpen}
          className="flex min-h-14 w-full items-center justify-between gap-3 px-5 text-left focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white lg:hidden"
          onClick={() => setIsOpen((current) => !current)}
          type="button"
        >
          <span>Cooking {count}</span>
          <svg aria-hidden="true" className={`size-5 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        <span className="hidden px-5 pt-5 lg:block">Cooking {count}</span>
      </h2>
      <div className={`min-h-0 lg:flex lg:flex-col ${isOpen ? "" : "hidden"}`} id={contentId}>
        <ul className="mx-3 mb-3 divide-y divide-[#e5e1d8] rounded-2xl bg-white text-[#1c2c24] lg:mt-4 lg:min-h-0 lg:overflow-y-auto">
          {recipes.map((recipe) => {
            const manualCount = manualCounts.get(recipe.id) ?? 0;
            const totalCount = counts.get(recipe.id) ?? 1;
            const plannedCount = totalCount - manualCount;
            // Only the meal plan can remove its own batches, so pointing at the amount says where they came from.
            const source = plannedCount === 0 ? undefined
              : manualCount > 0 ? `${plannedCount} from your meal plan, ${manualCount} added here` : "From your meal plan";
            return (
              <li className="flex items-center justify-between gap-2 py-2 pl-4 pr-2" key={recipe.id}>
                <Link className="min-w-0 rounded-sm font-bold leading-snug underline-offset-2 [overflow-wrap:anywhere] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] lg:text-sm lg:leading-snug" href={`/recipes/${recipe.id}?from=grocery-list&listId=${encodeURIComponent(listId)}`}>
                  {recipe.name}
                </Link>
                <div className="flex shrink-0 items-center">
                  <button aria-label={`Remove one recipe batch of ${recipe.name}`} className={stepButton} disabled={disabled || manualCount === 0} onClick={() => onChangeCount(recipe.id, manualCount - 1)} type="button">−</button>
                  <span aria-label={`${totalCount} recipe ${totalCount === 1 ? "batch" : "batches"}`} className="min-w-7 text-center text-sm font-bold" title={source}>{totalCount}×</span>
                  <button aria-label={`Add another recipe batch of ${recipe.name}`} className={stepButton} disabled={disabled || occurrences.length >= MAX_GROCERY_RECIPES} onClick={() => onChangeCount(recipe.id, manualCount + 1)} type="button">+</button>
                </div>
              </li>
            );
          })}
        </ul>
        <Plank slim />
      </div>
    </section>
  );
}
