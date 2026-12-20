"use client";

import { useEffect, useRef, useState } from "react";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import { usePantryAvailability } from "@/hooks/usePantryAvailability";
import { calculateIngredientAvailability } from "@/lib/grocery-list";

export type MealPlannerRecipe = {
  id: string;
  name: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack" | "dessert" | null;
  updatedAt: string;
  imageUrl: string | null;
  timeMinutes: number | null;
  servings: number | null;
  ingredients: Array<{
    name: string;
    quantity: string | null;
    unit: string | null;
  }>;
};

type MealRecipeDialogProps = {
  dayLabel: string;
  open: boolean;
  recipes: MealPlannerRecipe[];
  onAdd: (recipeId: string) => void;
  onClose: () => void;
};

export default function MealRecipeDialog({
  dayLabel,
  open,
  recipes,
  onAdd,
  onClose,
}: MealRecipeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [search, setSearch] = useState("");
  const [mealType, setMealType] = useState("all");
  const pantry = usePantryAvailability(open);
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
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e1d8] px-5 py-4">
          <div>
            <h2
              className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]"
              id="meal-recipe-dialog-title"
            >
              Add meal
            </h2>
            <p
              className="mt-1 text-sm leading-6 text-[#6f7a71]"
              id="meal-recipe-dialog-description"
            >
              Choose a recipe for {dayLabel}.
            </p>
          </div>
          <button
            aria-label="Close recipe picker"
            className="pantry-dialog-close"
            onClick={closeDialog}
            ref={closeRef}
            type="button"
          >
            Close
          </button>
        </div>

        <div className="min-h-28 flex-1 overflow-y-auto px-5 py-4">
          <label
            className="block text-xs font-bold uppercase tracking-[0.12em] text-[#6f7a71]"
            htmlFor="meal-recipe-search"
          >
            Search recipes
          </label>
          <input
            className="mt-2 h-11 w-full rounded-lg border border-[#d8d3c8] bg-white px-3 text-sm font-semibold text-[#24342b] outline-none placeholder:text-[#a0a69e] focus:border-[#35644f]"
            id="meal-recipe-search"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a recipe by name"
            ref={searchRef}
            type="search"
            value={search}
          />
          <label
            className="mt-4 block text-xs font-bold uppercase tracking-[0.12em] text-[#6f7a71]"
            htmlFor="meal-recipe-type"
          >
            Meal type
          </label>
          <select
            className="mt-2 h-11 w-full rounded-lg border border-[#d8d3c8] bg-white px-3 text-sm font-semibold text-[#24342b] focus:border-[#35644f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
            id="meal-recipe-type"
            onChange={(event) => setMealType(event.target.value)}
            value={mealType}
          >
            <option value="all">All meal types</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
            <option value="dessert">Dessert</option>
          </select>
          {pantry.error ? (
            <p className="mt-3 text-xs font-semibold text-[#8a6b2f]" role="alert">
              Pantry availability could not be refreshed. <button className="underline" onClick={pantry.retry} type="button">Try again</button>
            </p>
          ) : !pantry.items ? (
            <p className="mt-3 text-xs font-semibold text-[#69736b]" role="status">Checking pantry availability...</p>
          ) : null}
          {filteredRecipes.length === 0 ? (
            <p className="py-6 text-sm text-[#6f7a71]" role="status">
              {recipes.length === 0
                ? "No recipes yet. Add a recipe to use it in your meal plan."
                : "No recipes match these filters."}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {filteredRecipes.map((recipe) => {
                const availability = pantry.items ? calculateIngredientAvailability(recipe, pantry.items) : null;
                const availableCount = availability?.filter((row) => row.status === "full").length ?? 0;
                return (
                <li
                  className="flex items-center gap-3 rounded-xl border border-[#e5e1d8] bg-white p-3"
                  key={recipe.id}
                >
                  <RecipeThumbnail className="h-20 w-20 shrink-0 sm:h-24 sm:w-24" id={recipe.id} imageUrl={recipe.imageUrl} name={recipe.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#24342b]">
                      {recipe.name}
                    </p>
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#78837b]">
                      {recipe.timeMinutes !== null ? <span>◷ {recipe.timeMinutes} min</span> : null}
                      <span>{recipe.ingredients.length} {recipe.ingredients.length === 1 ? "ingredient" : "ingredients"}</span>
                    </p>
                    {availability && recipe.ingredients.length > 0 ? (
                      <p className="mt-1 text-xs font-bold text-[#35644f]">{availableCount}/{availability.length} ingredients available</p>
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
              );})}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
