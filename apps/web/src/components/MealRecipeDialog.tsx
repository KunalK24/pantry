"use client";

import { useEffect, useRef, useState } from "react";
import RecipeThumbnail from "@/components/RecipeThumbnail";

export type MealPlannerRecipe = {
  id: string;
  name: string;
  description: string | null;
  updatedAt: string;
  imageUrl: string | null;
  mealType: string | null;
  timeMinutes: number | null;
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
  const filteredRecipes = recipes.filter((recipe) =>
    recipe.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      setSearch("");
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
      className="m-auto max-h-[min(38rem,calc(100dvh-2rem))] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#ded9cf] bg-[#fbfaf6] p-0 text-[#24342b] shadow-[0_24px_60px_rgba(42,48,38,0.18)] backdrop:bg-[#24342b]/35"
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
            className="rounded-lg px-2 py-1 text-sm font-bold text-[#6f7a71] hover:bg-[#edf3ed] hover:text-[#35644f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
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
          {filteredRecipes.length === 0 ? (
            <p className="py-6 text-sm text-[#6f7a71]" role="status">
              {recipes.length === 0
                ? "No recipes yet. Add a recipe to use it in your meal plan."
                : "No recipes match your search."}
            </p>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {filteredRecipes.map((recipe) => (
                <li
                  className="flex flex-col gap-3 rounded-xl border border-[#e5e1d8] bg-white p-3"
                  key={recipe.id}
                >
                  <RecipeThumbnail className="aspect-[4/3] w-full" id={recipe.id} imageUrl={recipe.imageUrl} name={recipe.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#24342b]">
                      {recipe.name}
                    </p>
                    {recipe.description ? (
                      <p className="mt-1 line-clamp-2 text-sm text-[#6f7a71]">
                        {recipe.description}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs font-semibold text-[#78837b]">{[recipe.mealType, recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.ingredients.length} ingredients`].filter(Boolean).join(" · ")}</p>
                  </div>
                  <button
                    className="min-h-10 rounded-xl bg-[#e8f0e8] px-4 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#dcebdd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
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
