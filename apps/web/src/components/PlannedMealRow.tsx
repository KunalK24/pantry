import { recipeImagePath, type RecipeSummary } from "@pantry/shared/recipe";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import RemoveIcon from "@/components/RemoveIcon";

type PlannedMealRowProps = {
  recipe: RecipeSummary | undefined;
  recipeId: string;
  weekStart: string;
  /** What the servings field shows; it can be invalid while the person types. */
  servingsInput: string;
  servingsInvalid: boolean;
  disabled: boolean;
  copyDisabled: boolean;
  onChangeServings: (value: string) => void;
  onCopy: () => void;
  onRemove: () => void;
  removeLabel: string;
  dayOffset: number;
  mealKey: string;
};

const iconButton = "flex min-h-11 min-w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 xl:min-h-9 xl:min-w-9";

/** One planned meal. Its details read as text; the pencil opens servings and copying. */
export default function PlannedMealRow({
  recipe, recipeId, weekStart, servingsInput, servingsInvalid, disabled, copyDisabled,
  onChangeServings, onCopy, onRemove, removeLabel, dayOffset, mealKey,
}: PlannedMealRowProps) {
  const inputId = useId();
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const name = recipe?.name ?? "Recipe details unavailable";
  // A meal on a recipe without a yield always uses one full batch.
  const canPlanServings = recipe ? Boolean(recipe.servings) : servingsInput !== "";
  const servingsText = servingsInvalid
    ? "Check servings"
    : servingsInput
      ? `${servingsInput} ${servingsInput === "1" ? "serving" : "servings"}`
      : recipe?.servings ? `1 batch (${recipe.servings})` : "1 batch";

  function finishEditing() {
    setIsEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  }

  return (
    <li className="rounded-lg bg-white p-2.5 sm:p-3 xl:p-2">
      <div className="flex min-w-0 items-start gap-3 xl:flex-col xl:items-stretch xl:gap-1">
        <RecipeThumbnail
          className="h-12 w-12 shrink-0 sm:h-14 sm:w-14 xl:hidden"
          id={recipeId}
          imageUrl={recipeImagePath(recipe ?? { imageUrl: null }, "thumb")}
          name={recipe?.name ?? "Recipe"}
        />
        <div className="min-w-0 flex-1 self-center xl:self-stretch">
          <Link
            className="line-clamp-2 rounded-sm [font-family:Georgia,serif] text-base font-bold leading-snug text-[#24342b] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] xl:line-clamp-3 xl:text-sm"
            href={`/recipes/${recipeId}?from=meal-planner&week=${weekStart}`}
          >
            {name}
          </Link>
          {recipe ? (
            <p className="mt-1 flex flex-wrap gap-x-2 text-xs font-semibold text-[#78837b]">
              {recipe.timeMinutes !== null ? <span>{recipe.timeMinutes} min</span> : null}
              {recipe.timeMinutes !== null ? <span aria-hidden="true">·</span> : null}
              <span className={servingsInvalid ? "text-red-800" : undefined}>{servingsText}</span>
            </p>
          ) : null}
        </div>
        <div className="-mr-1.5 flex shrink-0 items-center self-center xl:-mx-1 xl:mr-0 xl:justify-end xl:self-stretch">
          <button
            aria-expanded={isEditing}
            aria-label={`Change servings or copy ${name}`}
            className={`${iconButton} text-[#35644f] hover:bg-[#edf3ed] focus-visible:outline-[#35644f] aria-expanded:bg-[#edf3ed]`}
            disabled={disabled}
            onClick={() => {
              if (isEditing) {
                finishEditing();
              } else {
                setIsEditing(true);
              }
            }}
            ref={editButtonRef}
            title="Edit meal"
            type="button"
          >
            <ActionIcon action="edit" className="h-5 w-5 xl:h-4 xl:w-4" />
          </button>
          <button
            aria-label={removeLabel}
            className={`${iconButton} text-[#9b4f40] hover:bg-[#f6e8e2] focus-visible:outline-[#9b4f40]`}
            data-meal-remove-day={dayOffset}
            data-meal-remove-key={mealKey}
            disabled={disabled}
            onClick={onRemove}
            title="Remove meal"
            type="button"
          >
            <RemoveIcon className="h-5 w-5 xl:h-4 xl:w-4" />
          </button>
        </div>
      </div>
      {isEditing ? (
        <div
          className="mt-3 border-t border-[#ebe9e1] pt-3"
          onKeyDown={(event) => {
            if (event.key === "Escape" || (event.key === "Enter" && event.target instanceof HTMLInputElement)) {
              event.preventDefault();
              finishEditing();
            }
          }}
        >
          {canPlanServings ? (
            <div>
              <label className="text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]" htmlFor={`${inputId}-servings`}>
                Planned servings
              </label>
              <input
                aria-describedby={`${inputId}-servings-help`}
                aria-invalid={servingsInvalid}
                autoFocus
                className="mt-1 h-11 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-base font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:opacity-50 sm:h-10 sm:w-32 sm:text-sm xl:w-full"
                disabled={disabled}
                inputMode="numeric"
                max={10_000}
                min={1}
                onChange={(event) => onChangeServings(event.target.value)}
                placeholder={recipe?.servings ? String(recipe.servings) : undefined}
                type="number"
                value={servingsInput}
              />
              <p className={`mt-1 text-xs ${servingsInvalid ? "text-red-800" : "text-[#78837b]"}`} id={`${inputId}-servings-help`}>
                {servingsInvalid ? "Enter 1 to 10,000, or leave blank." : recipe?.servings
                  ? `Blank uses one batch (${recipe.servings} servings).`
                  : "This recipe needs a yield before planned servings can scale it. Clear the field to use one batch."}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#69766c]">One recipe batch. Add a recipe yield to plan servings.</p>
          )}
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2 xl:flex xl:flex-wrap">
            <button className="pantry-button-secondary" disabled={copyDisabled} onClick={onCopy} type="button">
              Copy to other days
            </button>
            <button className="pantry-button-primary px-5" onClick={finishEditing} type="button">Done</button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
