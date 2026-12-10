"use client";

import { clearClientCache, clientFetch } from "@/lib/client-cache";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  calculateRecipeAvailability,
  type PantryItemForGroceryList,
  type RecipeForGroceryList,
} from "@/lib/grocery-list";
import RecipeThumbnail from "@/components/RecipeThumbnail";

export type RecipePickerOption = RecipeForGroceryList & {
  description: string | null;
  updatedAt: string;
  imageUrl: string | null;
  mealType: string | null;
  timeMinutes: number | null;
};

export type RecipePickerLoadState =
  | { status: "loading" }
  | { status: "ready"; recipes: RecipePickerOption[] }
  | { status: "error" };

type RecipeLibraryResponse = { recipes: RecipePickerOption[] };

type RecipePickerDialogProps = {
  disabled?: boolean;
  maxSelections: number;
  selectedRecipes: RecipePickerOption[];
  onCommit: (recipes: RecipePickerOption[]) => void;
  onLoadStateChange: (state: RecipePickerLoadState) => void;
  pantryItems: PantryItemForGroceryList[];
  pantryStatus: "loading" | "ready" | "error";
};

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isIngredient(value: unknown) {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    (!("normalizedName" in value) || typeof value.normalizedName === "string") &&
    "quantity" in value &&
    isNullableString(value.quantity) &&
    "unit" in value &&
    isNullableString(value.unit) &&
    (!("brand" in value) || isNullableString(value.brand)) &&
    (!("modifiers" in value) || (Array.isArray(value.modifiers) && value.modifiers.every((modifier) => typeof modifier === "string"))) &&
    (!("packageQuantity" in value) || isNullableString(value.packageQuantity)) &&
    (!("packageUnit" in value) || isNullableString(value.packageUnit))
  );
}

function isRecipeOption(value: unknown): value is RecipePickerOption {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "description" in value &&
    (typeof value.description === "string" || value.description === null) &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string" &&
    "imageUrl" in value && isNullableString(value.imageUrl) &&
    "mealType" in value && isNullableString(value.mealType) &&
    "timeMinutes" in value && (typeof value.timeMinutes === "number" || value.timeMinutes === null) &&
    "ingredients" in value &&
    Array.isArray(value.ingredients) &&
    value.ingredients.every(isIngredient)
  );
}

function isRecipeLibraryResponse(
  payload: unknown,
): payload is RecipeLibraryResponse {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "recipes" in payload &&
    Array.isArray(payload.recipes) &&
    payload.recipes.every(isRecipeOption)
  );
}

function countSelections(recipes: RecipePickerOption[]) {
  const counts = new Map<string, number>();
  for (const recipe of recipes) {counts.set(recipe.id, (counts.get(recipe.id) ?? 0) + 1);}
  return counts;
}

export default function RecipePickerDialog({
  disabled = false,
  maxSelections,
  selectedRecipes,
  onCommit,
  onLoadStateChange,
  pantryItems,
  pantryStatus,
}: RecipePickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [recipes, setRecipes] = useState<RecipePickerOption[] | null>(null);
  const [draftCounts, setDraftCounts] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    onLoadStateChange({ status: "loading" });

    clientFetch("/api/recipes", { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isRecipeLibraryResponse(payload)) {
          throw new Error("Unable to load your recipes.");
        }

        if (!active) {
          return;
        }

        setRecipes(payload.recipes);
        onLoadStateChange({ status: "ready", recipes: payload.recipes });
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

        setRecipes(null);
        setError("Unable to load your recipes. Please try again.");
        onLoadStateChange({ status: "error" });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [onLoadStateChange, requestNumber]);

  const availabilityByRecipeId = useMemo(
    () =>
      new Map(
        (recipes ?? []).map((recipe) => [
          recipe.id,
          calculateRecipeAvailability(recipe, pantryItems),
        ]),
      ),
    [pantryItems, recipes],
  );
  const filteredRecipes = useMemo(() => (recipes ?? []).filter((recipe) =>
    recipe.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  ), [recipes, search]);
  const totalSelections = [...draftCounts.values()].reduce((total, count) => total + count, 0);

  function openDialog() {
    setDraftCounts(countSelections(selectedRecipes));
    setSearch("");
    dialogRef.current?.showModal();
    requestAnimationFrame(() => {
      (searchRef.current ?? firstOptionRef.current ?? closeRef.current)?.focus();
    });
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleClose() {
    setDraftCounts(countSelections(selectedRecipes));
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
    onCommit((recipes ?? []).flatMap((recipe) => Array.from({ length: draftCounts.get(recipe.id) ?? 0 }, () => recipe)));
    closeDialog();
  }

  function retry() {
    setRecipes(null);
    setError(null);
    onLoadStateChange({ status: "loading" });
    clearClientCache();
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
              className="rounded-lg px-2 py-1 text-sm font-bold text-[#6f7a71] hover:bg-[#edf3ed] hover:text-[#35644f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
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
                  className="rounded-lg border border-[#ded9cf] bg-white px-3 py-2 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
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
                      <div className={`flex items-center gap-3 rounded-2xl border bg-white p-3 ${count > 0 ? "border-[#35644f] ring-1 ring-[#35644f]" : "border-[#e5e1d8]"}`}>
                        <RecipeThumbnail className="h-20 w-20 sm:h-24 sm:w-24" id={recipe.id} imageUrl={recipe.imageUrl} name={recipe.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-[#24342b]">
                            {recipe.name}
                          </span>
                          <span className="mt-1 block text-xs font-semibold text-[#78837b]">{[recipe.mealType ? recipe.mealType.charAt(0).toUpperCase() + recipe.mealType.slice(1) : null, recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.ingredients.length} ingredients`].filter(Boolean).join(" · ")}</span>
                          {pantryStatus === "ready" ? (
                            <>
                              <span className="mt-1 block text-xs font-bold text-[#35644f]">
                                {availabilityByRecipeId.get(recipe.id)?.available ?? 0}
                                /{availabilityByRecipeId.get(recipe.id)?.total ?? 0}{" "}
                                ingredients available
                              </span>
                              {availabilityByRecipeId.get(recipe.id)?.tentativeNames?.length ? (
                                <span className="mt-1 block text-xs font-semibold text-[#9b5f34]">
                                  {availabilityByRecipeId.get(recipe.id)?.tentativeNames?.length} package size unverified
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="mt-1 block text-xs font-semibold text-[#8b958c]">
                              {pantryStatus === "loading"
                                ? "Checking pantry availability..."
                                : "Pantry availability unavailable"}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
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
              className="rounded-lg border border-[#ded9cf] bg-white px-4 py-2 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
              onClick={closeDialog}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-xl bg-[#35644f] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#2d5644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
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
