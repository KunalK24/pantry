"use client";

import { recipeImagePath, type RecipeSummary } from "@pantry/shared/recipe";
import { assumedStaplesText } from "@pantry/shared/staples";
import { useEffect, useRef, useState } from "react";
import DialogHeader from "@/components/DialogHeader";
import MealSlotChoice from "@/components/MealSlotChoice";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import type { MealSlot } from "@/lib/meal-slots";

type MealRecipeDialogProps = {
  dayLabel: string;
  mealSlot: MealSlot;
  open: boolean;
  recipes: RecipeSummary[];
  onAdd: (recipeId: string) => void;
  onChangeMealSlot: (slot: MealSlot) => void;
  onClose: () => void;
};

export default function MealRecipeDialog({
  dayLabel,
  mealSlot,
  open,
  recipes,
  onAdd,
  onChangeMealSlot,
  onClose,
}: MealRecipeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [search, setSearch] = useState("");
  const [mealType, setMealType] = useState("all");
  const filteredRecipes = recipes.filter((recipe) =>
    recipe.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (mealType === "all" || recipe.mealType === mealType),
  );

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      setSearch("");
      setMealType("all");
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      dialog.showModal();
      requestAnimationFrame(() => {
        (searchRef.current ?? closeRef.current)?.focus();
      });
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleClose() {
    onClose();
    returnFocusRef.current?.focus();
  }

  return (
    <dialog
      aria-describedby="meal-recipe-dialog-description"
      aria-labelledby="meal-recipe-dialog-title"
      className="pantry-dialog pantry-dialog-compact pantry-dialog-scroll"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closeDialog();
        }
      }}
      onClose={handleClose}
      ref={dialogRef}
    >
      <div className="flex max-h-[min(38rem,calc(100dvh-2rem))] flex-col">
        <DialogHeader closeLabel="Close recipe picker" closeRef={closeRef} description={<>Choose a recipe for {dayLabel}.</>} descriptionId="meal-recipe-dialog-description" onClose={closeDialog} title="Add meal" titleId="meal-recipe-dialog-title" tone="planner" />

        <div className="min-h-28 flex-1 overflow-y-auto px-5 py-4">
          <MealSlotChoice label="Plan it for" onChange={onChangeMealSlot} value={mealSlot} />
          <label
            className="mt-4 block pantry-label mb-0!"
            htmlFor="meal-recipe-search"
          >
            Search recipes
          </label>
          <input
            className="mt-2 pantry-input"
            id="meal-recipe-search"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a recipe by name"
            ref={searchRef}
            type="search"
            value={search}
          />
          <label
            className="mt-4 block pantry-label mb-0!"
            htmlFor="meal-recipe-type"
          >
            Recipe type
          </label>
          <select
            className="mt-2 pantry-input"
            id="meal-recipe-type"
            onChange={(event) => setMealType(event.target.value)}
            value={mealType}
          >
            <option value="all">All recipe types</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
            <option value="dessert">Dessert</option>
          </select>
          {filteredRecipes.length === 0 ? (
            <p className="py-6 text-sm text-[#6f7a71]" role="status">
              {recipes.length === 0
                ? "No recipes yet. Add a recipe to use it in your meal plan."
                : "No recipes match these filters."}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {filteredRecipes.map((recipe) => (
                <li
                  className="flex items-center gap-3 rounded-xl border border-[#e5e1d8] bg-white p-3"
                  key={recipe.id}
                >
                  <RecipeThumbnail className="h-16 w-16 shrink-0 sm:h-24 sm:w-24" id={recipe.id} imageUrl={recipeImagePath(recipe, "thumb")} name={recipe.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#24342b]">
                      {recipe.name}
                    </p>
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#78837b]">
                      {recipe.timeMinutes !== null ? <span>◷ {recipe.timeMinutes} min</span> : null}
                      <span>{recipe.ingredientCount} {recipe.ingredientCount === 1 ? "ingredient" : "ingredients"}</span>
                    </p>
                    {recipe.ingredientCount > 0 ? (
                      <p className="mt-1 text-xs font-bold text-[#35644f]">{recipe.availability.available}/{recipe.availability.total} ingredients available{recipe.availability.assumed ? ` · ${assumedStaplesText(recipe.availability.assumed)}` : ""}</p>
                    ) : null}
                  </div>
                  <button
                    className="min-h-10 shrink-0 rounded-xl bg-[#e8f0e8] px-4 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#dcebdd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
                    onClick={() => onAdd(recipe.id)}
                    type="button"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
