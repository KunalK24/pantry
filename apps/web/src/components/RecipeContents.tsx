import { recipeSourceName } from "@pantry/shared/friends";
import type { IngredientAvailability, RecipeIngredient } from "@pantry/shared/recipe";

import IngredientAvailabilityNote from "@/components/IngredientAvailabilityNote";

export const sectionHeading = "[font-family:Georgia,serif] text-[2rem] font-bold leading-none tracking-[-0.03em] text-[#1c2c24]";

const ABBREVIATED_UNITS: Readonly<Record<string, string>> = {
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  ounce: "oz",
  ounces: "oz",
  pound: "lb",
  pounds: "lb",
  gram: "g",
  grams: "g",
  kilogram: "kg",
  kilograms: "kg",
  milliliter: "ml",
  milliliters: "ml",
  liter: "L",
  liters: "L",
};

function displayIngredientAmount(ingredient: RecipeIngredient): string {
  const unit = ingredient.unit?.trim() ?? "";
  return [ingredient.quantity?.trim(), ABBREVIATED_UNITS[unit.toLowerCase()] ?? unit]
    .filter(Boolean)
    .join(" ");
}

/** A recipe's ingredients, each with what the pantry has of it once that is known. */
export function RecipeIngredients({ ingredients, availability }: { ingredients: RecipeIngredient[]; availability: IngredientAvailability[] | null }) {
  return ingredients.length ? (
    <ul className="mt-4 divide-y divide-[#e2d3a9]">
      {ingredients.map((ingredient, index) => {
        const amount = displayIngredientAmount(ingredient);
        return (
          <li className="py-3 text-base leading-6" key={`${ingredient.name}-${index}`}>
            {amount ? <><span className="font-semibold text-[#35644f]">{amount}</span>{" "}</> : null}
            {ingredient.name}
            {availability?.[index] ? (
              <span className="mt-1 block"><IngredientAvailabilityNote row={availability[index]} /></span>
            ) : null}
          </li>
        );
      })}
    </ul>
  ) : <p className="mt-4 text-sm text-[#6f7a71]">No ingredients added.</p>;
}

export function RecipeSteps({ steps }: { steps: string[] }) {
  return steps.length ? (
    <ol className="mt-5 space-y-6 text-lg leading-8 text-[#1c2c24]">
      {steps.map((step, index) => (
        <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3" key={index}>
          <span aria-hidden="true" className="[font-family:Georgia,serif] text-[2rem] font-bold leading-8 text-[#a04d38]">{index + 1}</span>
          <span className="whitespace-pre-wrap">{step}</span>
        </li>
      ))}
    </ol>
  ) : <p className="mt-4 text-sm text-[#6f7a71]">No instructions added.</p>;
}

/** Credits the page a recipe was imported from. */
export function RecipeSource({ sourceUrl, className }: { sourceUrl?: string | null; className: string }) {
  const name = recipeSourceName(sourceUrl);
  return sourceUrl && name ? (
    <p className={className}>Original: <a className="underline underline-offset-4 [overflow-wrap:anywhere]" href={sourceUrl} rel="noopener noreferrer nofollow" target="_blank">{name}</a></p>
  ) : null;
}
