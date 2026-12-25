import { recipeImagePath, type RecipeSummary } from "@pantry/shared/recipe";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import RemoveIcon from "@/components/RemoveIcon";
import { isMealSlot, MEAL_SLOTS, mealSlotLabel, type MealSlot } from "@/lib/meal-slots";

type PlannedMealCardProps = {
  recipe: RecipeSummary | undefined;
  recipeId: string;
  /** Null for a meal from an earlier plan that has no meal type yet. */
  mealSlot: MealSlot | null;
  weekStart: string;
  /** What the servings field shows; it can be invalid while the person types. */
  servingsInput: string;
  servingsInvalid: boolean;
  disabled: boolean;
  copyDisabled: boolean;
  onChangeMealSlot: (slot: MealSlot) => void;
  onChangeServings: (value: string) => void;
  onCopy: () => void;
  onRemove: () => void;
  removeLabel: string;
  dayOffset: number;
  mealKey: string;
};

const iconButton = "flex min-h-11 min-w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

const slotTones: Record<MealSlot, string> = {
  breakfast: "bg-[#ecc068] text-[#1c2c24]",
  lunch: "bg-[#cfdccb] text-[#1c2c24]",
  dinner: "bg-[#5d3e48] text-[#fff4df]",
  snacks: "bg-[#e8c3ad] text-[#1c2c24]",
};

/** One planned meal, as a wide card in its day. The pencil opens its details. */
export default function PlannedMealCard({
  recipe, recipeId, mealSlot, weekStart, servingsInput, servingsInvalid, disabled, copyDisabled,
  onChangeMealSlot, onChangeServings, onCopy, onRemove, removeLabel, dayOffset, mealKey,
}: PlannedMealCardProps) {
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
    <li className="overflow-hidden rounded-xl bg-white shadow-[0_2px_8px_rgba(28,44,36,0.14)]">
      <div className="flex">
        {/* The cover fills the card without setting its height, so every card in a day matches. */}
        <div className="relative w-20 shrink-0 sm:w-28">
          <RecipeThumbnail
            className="absolute inset-0 h-full w-full rounded-none!"
            id={recipeId}
            imageUrl={recipeImagePath(recipe ?? { imageUrl: null }, "thumb")}
            name={recipe?.name ?? "Recipe"}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-x-2 p-2.5 sm:flex-nowrap sm:px-3.5">
          <div className="min-w-0 max-sm:w-full sm:flex-1">
            <p className={`mb-1.5 w-fit rounded-full px-2.5 py-0.5 text-xs font-bold ${mealSlot ? slotTones[mealSlot] : "bg-[#fff0cf] text-[#71502b]"}`}>
              {mealSlot ? mealSlotLabel(mealSlot) : "No meal type"}
            </p>
            <Link
              className="line-clamp-3 rounded-sm [font-family:Georgia,serif] text-base font-bold leading-tight text-[#1c2c24] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
              href={`/recipes/${recipeId}?from=meal-planner&week=${weekStart}`}
            >
              {name}
            </Link>
            {recipe ? (
              <p className="mt-1 text-xs font-semibold text-[#69766c]">
                {recipe.timeMinutes !== null ? `${recipe.timeMinutes} min · ` : null}
                <span className={servingsInvalid ? "text-red-800" : undefined}>{servingsText}</span>
              </p>
            ) : null}
          </div>
          <div className="-mr-1.5 flex shrink-0 max-sm:-mb-1.5">
            <button
              aria-expanded={isEditing}
              aria-label={`Change meal, servings or copy ${name}`}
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
              <ActionIcon action="edit" className="h-5 w-5" />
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
              <RemoveIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
      {isEditing ? (
        <div
          className="border-t border-[#ebe9e1] p-2.5"
          onKeyDown={(event) => {
            if (event.key === "Escape" || (event.key === "Enter" && event.target instanceof HTMLInputElement)) {
              event.preventDefault();
              finishEditing();
            }
          }}
        >
          <label className="block text-xs font-bold uppercase tracking-[0.12em] text-[#69766c]" htmlFor={`${inputId}-slot`}>Meal</label>
          <select
            autoFocus
            className="mb-3 mt-1 h-11 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-base font-semibold text-[#24342b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50 sm:h-10 sm:w-40 sm:text-sm"
            disabled={disabled}
            id={`${inputId}-slot`}
            onChange={(event) => {
              const select = event.currentTarget;
              if (isMealSlot(select.value)) {
                onChangeMealSlot(select.value);
                // The card can move within its day, which would drop the focus.
                requestAnimationFrame(() => select.focus());
              }
            }}
            value={mealSlot ?? ""}
          >
            {mealSlot ? null : <option disabled value="">Choose</option>}
            {MEAL_SLOTS.map((slot) => <option key={slot} value={slot}>{mealSlotLabel(slot)}</option>)}
          </select>
          {canPlanServings ? (
            <div>
              <label className="text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]" htmlFor={`${inputId}-servings`}>
                Planned servings
              </label>
              <input
                aria-describedby={`${inputId}-servings-help`}
                aria-invalid={servingsInvalid}
                className="mt-1 h-11 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-base font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:opacity-50 sm:h-10 sm:w-32 sm:text-sm"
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
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="pantry-button-secondary grow whitespace-nowrap max-sm:px-4!" disabled={copyDisabled} onClick={onCopy} type="button">
              Copy to other days
            </button>
            <button className="pantry-button-primary grow" onClick={finishEditing} type="button">Done</button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
