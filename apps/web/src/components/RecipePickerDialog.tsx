"use client";

import { clientFetch, invalidateClientCache } from "@/lib/client-cache";

import { isRecipeSummaryPage, recipeImagePath, type RecipeSummary } from "@pantry/shared/recipe";
import { useEffect, useMemo, useRef, useState } from "react";

import RecipeThumbnail from "@/components/RecipeThumbnail";

const RECIPES_PATH = "/api/recipes?view=summary";

type RecipePickerDialogProps = {
  disabled?: boolean;
  maxSelections: number;
  /** How many batches of each recipe are already chosen. */
  selectedCounts: ReadonlyMap<string, number>;
  onCommit: (counts: ReadonlyMap<string, number>) => void;
};

export default function RecipePickerDialog({
  disabled = false,
  maxSelections,
  selectedCounts,
  onCommit,
}: RecipePickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [recipes, setRecipes] = useState<RecipeSummary[] | null>(null);
  const [draftCounts, setDraftCounts] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    // Nothing is loaded until the picker is first opened.
    if (requestNumber === 0) {
      return;
    }
    const controller = new AbortController();
    let active = true;

    clientFetch(RECIPES_PATH, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isRecipeSummaryPage(payload)) {
          throw new Error("Unable to load your recipes.");
        }

        if (!active) {
          return;
        }

        setRecipes(payload.recipes);
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }

        if (!active) {
          return;
        }

        setError("Unable to load your recipes. Please try again.");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestNumber]);

  const filteredRecipes = useMemo(() => (recipes ?? []).filter((recipe) =>
    recipe.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  ), [recipes, search]);
  const totalSelections = [...draftCounts.values()].reduce((total, count) => total + count, 0);

  function openDialog() {
    setDraftCounts(new Map(selectedCounts));
    setSearch("");
    setRequestNumber((current) => current + 1);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => {
      (searchRef.current ?? firstOptionRef.current ?? closeRef.current)?.focus();
    });
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleClose() {
    setDraftCounts(new Map(selectedCounts));
    triggerRef.current?.focus();
  }

  function changeCount(id: string, amount: number) {
    setDraftCounts((current) => {
      const next = new Map(current);
      const count = Math.max(0, (next.get(id) ?? 0) + amount);
      if (count === 0) {next.delete(id);}
      else {next.set(id, count);}
      return next;
    });
  }

  function commitSelection() {
    const known = new Set(recipes?.map((recipe) => recipe.id));
    onCommit(new Map([...draftCounts].filter(([id]) => known.has(id))));
    closeDialog();
  }

  function retry() {
    setError(null);
    invalidateClientCache(["/api/recipes"]);
    setRequestNumber((current) => current + 1);
  }

  return (
    <>
      <button
        className="min-h-10 rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-4 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
        data-recipe-picker-trigger
        disabled={disabled}
        onClick={openDialog}
        ref={triggerRef}
        type="button"
      >
        Add from recipes
      </button>

      <dialog
        aria-describedby="recipe-picker-description"
        aria-labelledby="recipe-picker-title"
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
                id="recipe-picker-title"
              >
                Add from recipes
              </h2>
              <p
                className="mt-1 text-sm leading-6 text-[#6f7a71]"
                id="recipe-picker-description"
              >
                Choose how many times you plan to make each recipe to calculate the ingredients you still need.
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
            <label className="block text-xs font-bold uppercase tracking-[0.12em] text-[#6f7a71]" htmlFor="grocery-recipe-search">Search recipes</label>
            <input className="mt-2 mb-4 h-11 w-full rounded-lg border border-[#d8d3c8] bg-white px-3 text-sm font-semibold text-[#24342b] outline-none placeholder:text-[#a0a69e] focus:border-[#35644f]" id="grocery-recipe-search" onChange={(event) => setSearch(event.target.value)} placeholder="Find a recipe by name" ref={searchRef} type="search" value={search} />
            {error ? (
              <div className="space-y-3" role="alert">
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
                  {error}
                </p>
                <button
                  className="pantry-button-secondary"
                  onClick={retry}
                  type="button"
                >
                  Try again
                </button>
              </div>
            ) : recipes === null ? (
              <p className="text-sm font-semibold text-[#6f7a71]" role="status">
                Loading recipes...
              </p>
            ) : recipes.length === 0 ? (
              <p className="text-sm font-semibold text-[#6f7a71]">
                You have not created any recipes yet.
              </p>
            ) : filteredRecipes.length === 0 ? (
              <p className="text-sm text-[#6f7a71]" role="status">No recipes match your search.</p>
            ) : (
              <ul className="space-y-3">
                  {filteredRecipes.map((recipe, index) => {
                    const count = draftCounts.get(recipe.id) ?? 0;
                    return (
                    <li key={recipe.id}>
                      <div className={`flex items-center gap-3 rounded-2xl border bg-white p-3 max-sm:flex-wrap max-sm:gap-y-1 ${count > 0 ? "border-[#35644f] ring-1 ring-[#35644f]" : "border-[#e5e1d8]"}`}>
                        <RecipeThumbnail className="h-16 w-16 sm:h-24 sm:w-24" id={recipe.id} imageUrl={recipeImagePath(recipe, "thumb")} name={recipe.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-[#24342b]">
                            {recipe.name}
                          </span>
                          <span className="mt-1 block text-xs font-semibold text-[#78837b]">{[recipe.mealType ? recipe.mealType.charAt(0).toUpperCase() + recipe.mealType.slice(1) : null, recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.ingredientCount} ingredients`].filter(Boolean).join(" · ")}</span>
                          <span className="mt-1 block text-xs font-bold text-[#35644f]">
                            {recipe.availability.available}/{recipe.availability.total} ingredients available
                          </span>
                          {recipe.availability.tentative ? (
                            <span className="mt-1 block text-xs font-semibold text-[#9b5f34]">
                              {recipe.availability.tentative} package size unverified
                            </span>
                          ) : null}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end">
                          {count > 0 ? <>
                            <button aria-label={`Remove one portion of ${recipe.name}`} className="flex size-10 items-center justify-center rounded-lg border border-[#d8d3c8] text-xl font-bold text-[#35644f] hover:bg-[#edf3ed]" onClick={() => changeCount(recipe.id, -1)} type="button">−</button>
                            <span aria-label={`${count} portions`} className="min-w-7 text-center text-sm font-bold text-[#24342b]">{count}</span>
                          </> : null}
                          <button aria-label={count > 0 ? `Add another portion of ${recipe.name}` : `Add ${recipe.name}`} className="flex size-10 items-center justify-center rounded-lg border border-[#d8d3c8] text-xl font-bold text-[#35644f] hover:bg-[#edf3ed] disabled:opacity-50" disabled={totalSelections >= maxSelections} onClick={() => changeCount(recipe.id, 1)} ref={index === 0 ? firstOptionRef : undefined} type="button">+</button>
                        </span>
                      </div>
                    </li>
                  );})}
                </ul>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-[#e5e1d8] px-5 py-4">
            <button
              className="pantry-button-secondary"
              onClick={closeDialog}
              type="button"
            >
              Cancel
            </button>
            <button
              className="pantry-button-primary"
              disabled={disabled || recipes === null || error !== null}
              onClick={commitSelection}
              type="button"
            >
              Apply recipes
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
