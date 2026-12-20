"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import ActionIcon from "@/components/ActionIcon";
import CreateRecipeDialog from "@/components/CreateRecipeDialog";
import FavoriteHeart from "@/components/FavoriteHeart";
import ImportRecipeDialog from "@/components/ImportRecipeDialog";
import RecipeCard from "@/components/RecipeCard";
import {
  calculateIngredientAvailability,
  calculateRecipeAvailability,
  type PantryItemForGroceryList,
  type RecipeForGroceryList,
} from "@/lib/grocery-list";

type RecipeSummary = RecipeForGroceryList & {
  description: string | null;
  updatedAt: string;
  imageUrl: string | null;
  mealType: "breakfast" | "lunch" | "dinner" | "snack" | "dessert" | null;
  timeMinutes: number | null;
  isFavorite: boolean;
};

const mealTypes = ["breakfast", "lunch", "dinner", "snack", "dessert"] as const;
type MealFilter = "all" | "favorites" | (typeof mealTypes)[number];

function isMealType(value: unknown): value is RecipeSummary["mealType"] {
  return value === null || mealTypes.some((mealType) => mealType === value);
}

type LibraryResponse = { recipes: RecipeSummary[] };
type PantryResponse = { items: PantryItemForGroceryList[] };

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isIngredient(value: unknown) {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    "quantity" in value &&
    isNullableString(value.quantity) &&
    "unit" in value &&
    isNullableString(value.unit)
  );
}

function isRecipeSummary(value: unknown): value is RecipeSummary {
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
    "imageUrl" in value &&
    isNullableString(value.imageUrl) &&
    "mealType" in value &&
    isMealType(value.mealType) &&
    "timeMinutes" in value &&
    (value.timeMinutes === null || (typeof value.timeMinutes === "number" && Number.isSafeInteger(value.timeMinutes) && value.timeMinutes > 0)) &&
    "isFavorite" in value &&
    typeof value.isFavorite === "boolean" &&
    "ingredients" in value &&
    Array.isArray(value.ingredients) &&
    value.ingredients.every(isIngredient)
  );
}

function isPantryItem(value: unknown): value is PantryItemForGroceryList {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "quantity" in value &&
    isNullableString(value.quantity) &&
    "unit" in value &&
    isNullableString(value.unit)
  );
}

function isPantryResponse(payload: unknown): payload is PantryResponse {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "items" in payload &&
    Array.isArray(payload.items) &&
    payload.items.every(isPantryItem)
  );
}

function isLibraryResponse(payload: unknown): payload is LibraryResponse {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "recipes" in payload &&
    Array.isArray(payload.recipes) &&
    payload.recipes.every(isRecipeSummary)
  );
}

export function filterRecipes(recipes: RecipeSummary[], searchQuery: string, mealFilter: MealFilter, readyRecipeIds?: ReadonlySet<string>) {
  const query = searchQuery.trim().toLowerCase();
  return recipes.filter((recipe) => {
    if (readyRecipeIds && !readyRecipeIds.has(recipe.id)) {
      return false;
    }
    if (mealFilter === "favorites" && !recipe.isFavorite) {
      return false;
    }
    if (mealFilter !== "all" && mealFilter !== "favorites" && recipe.mealType !== mealFilter) {
      return false;
    }
    if (!query) {
      return true;
    }
    const searchableText = [
      recipe.name,
      recipe.description ?? "",
      ...recipe.ingredients.map((ingredient) => ingredient.name),
    ].join(" ").toLowerCase();
    return searchableText.includes(query);
  });
}

export function isRecipeReadyToCook(recipe: RecipeSummary, pantryItems: PantryItemForGroceryList[]) {
  const rows = calculateIngredientAvailability(recipe, pantryItems);
  return rows.length > 0 && rows.every((row) => row.status === "full");
}

export default function RecipeLibrary() {
  const [recipes, setRecipes] = useState<RecipeSummary[] | null>(() => peekClientCache("/api/recipes", isLibraryResponse)?.recipes ?? null);
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [pantryItems, setPantryItems] = useState<
    PantryItemForGroceryList[] | null
  >(() => peekClientCache("/api/pantry-items", isPantryResponse)?.items ?? null);
  const [pantryError, setPantryError] = useState(false);
  const [pantryRequestNumber, setPantryRequestNumber] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mealFilter, setMealFilter] = useState<MealFilter>("all");
  const [readyOnly, setReadyOnly] = useState(false);
  const [compactView, setCompactView] = useState(false);
  const [importRequested, setImportRequested] = useState(false);
  const [favoritePendingIds, setFavoritePendingIds] = useState<Set<string>>(() => new Set());
  const favoritePendingRef = useRef(new Set<string>());
  const [favoriteError, setFavoriteError] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("import") !== "1") {
      return;
    }
    const timeout = window.setTimeout(() => {
      setImportRequested(true);
      url.searchParams.delete("import");
      window.history.replaceState(window.history.state, "", url);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecipes() {
      try {
        const response = await clientFetch("/api/recipes", {
          signal: controller.signal,
        });
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isLibraryResponse(payload)) {
          throw new Error("Unable to load your recipes.");
        }

        setRecipes(payload.recipes);
        setError(null);
      } catch (requestError) {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }

        setError("Unable to load your recipes. Please try again.");
      }
    }

    void loadRecipes();

    return () => controller.abort();
  }, [requestNumber]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPantryItems() {
      try {
        const response = await clientFetch("/api/pantry-items", {
          signal: controller.signal,
        });
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isPantryResponse(payload)) {
          throw new Error("Unable to load pantry availability.");
        }

        setPantryItems(payload.items);
        setPantryError(false);
      } catch (requestError) {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }

        setPantryError(true);
      }
    }

    void loadPantryItems();

    return () => controller.abort();
  }, [pantryRequestNumber]);

  function retry() {
    setError(null);
    invalidateClientCache(["/api/recipes"]);
    setRequestNumber((current) => current + 1);
  }

  function retryPantry() {
    setPantryError(false);
    invalidateClientCache(["/api/pantry-items"]);
    setPantryRequestNumber((current) => current + 1);
  }

  async function handleDeleteRecipe(recipe: RecipeSummary) {
    if (deletingId !== null) {
      return;
    }

    const confirmed = window.confirm(
      `Delete ${recipe.name} from your recipe library?`,
    );
    if (!confirmed) {
      return;
    }

    setDeletingId(recipe.id);
    setDeleteError(null);

    try {
      const response = await clientFetch(`/api/recipes/${recipe.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);

        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Unable to delete the recipe.";

        throw new Error(message);
      }

      setRecipes(
        (current) =>
          current?.filter((currentRecipe) => currentRecipe.id !== recipe.id) ??
          null,
      );
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Unable to delete the recipe.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleFavoriteRecipe(recipe: RecipeSummary) {
    if (favoritePendingRef.current.has(recipe.id)) {
      return;
    }

    favoritePendingRef.current.add(recipe.id);
    setFavoritePendingIds(new Set(favoritePendingRef.current));
    setFavoriteError(null);
    setRecipes((current) => current?.map((item) => item.id === recipe.id ? { ...item, isFavorite: !recipe.isFavorite } : item) ?? null);
    try {
      const response = await clientFetch(`/api/recipes/${recipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: !recipe.isFavorite }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecipeSummary(payload)) {
        throw new Error("Unable to update favorite. Please try again.");
      }
      setRecipes((current) => current?.map((item) => item.id === recipe.id ? payload : item) ?? null);
    } catch (error) {
      setRecipes((current) => current?.map((item) => item.id === recipe.id ? { ...item, isFavorite: recipe.isFavorite } : item) ?? null);
      setFavoriteError(error instanceof Error ? error.message : "Unable to update favorite. Please try again.");
    } finally {
      favoritePendingRef.current.delete(recipe.id);
      setFavoritePendingIds(new Set(favoritePendingRef.current));
    }
  }

  const readyRecipeIds = useMemo(() => {
    if (!pantryItems) {
      return null;
    }
    return new Set((recipes ?? []).filter((recipe) => isRecipeReadyToCook(recipe, pantryItems)).map((recipe) => recipe.id));
  }, [recipes, pantryItems]);

  const visibleRecipes = useMemo(() => {
    if (recipes === null) {
      return null;
    }
    return filterRecipes(recipes, searchQuery, mealFilter, readyOnly ? readyRecipeIds ?? new Set<string>() : undefined);
  }, [recipes, searchQuery, mealFilter, readyOnly, readyRecipeIds]);

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    setSearchQuery(event.target.value);
  }

  let libraryContent;

  if (error) {
    libraryContent = (
      <div
        className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4"
        role="alert"
      >
        <p className="text-sm font-semibold text-red-800">{error}</p>
        <button
          className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
          onClick={retry}
          type="button"
        >
          Try again
        </button>
        {(!recipes || recipes.length === 0) ? (
          <div className="mt-3">
            <ImportRecipeDialog
              autoOpen={importRequested}
              onAutoOpened={() => setImportRequested(false)}
              onRecipeCreated={retry}
            />
          </div>
        ) : null}
      </div>
    );
  } else if (recipes === null) {
    libraryContent = (
      <p
        className="pantry-loading"
        role="status"
      >
        Loading recipes...
      </p>
    );
  } else if (recipes.length === 0) {
    libraryContent = (
      <div className="rounded-2xl border border-dashed border-[#d8d3c8] bg-white px-5 py-8 text-center">
        <h2 className="[font-family:Georgia,serif] text-xl font-bold text-[#24342b]">
          Your recipe book is ready.
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#6f7a71]">
          Create a recipe manually or import one from text, a URL, or an image.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ImportRecipeDialog autoOpen={importRequested} onAutoOpened={() => setImportRequested(false)} onRecipeCreated={retry} triggerClassName="pantry-button-primary" triggerLabel="+ Import recipe" />
          <CreateRecipeDialog onRecipeCreated={retry} triggerClassName="pantry-button-secondary" triggerLabel="Add manually" />
        </div>
      </div>
    );
  } else if (visibleRecipes?.length === 0) {
    libraryContent = (
      <div className="rounded-2xl border border-dashed border-[#d8d3c8] bg-white px-5 py-8 text-center">
        <h2 className="[font-family:Georgia,serif] text-xl font-bold text-[#24342b]">
          No recipes found.
        </h2>
        <p className="mt-3 text-sm text-[#6f7a71]">
          Try another filter or search by recipe name, description, or ingredient.
        </p>
        <button className="mt-4 rounded-lg px-3 py-2 text-sm font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" onClick={() => { setSearchQuery(""); setMealFilter("all"); setReadyOnly(false); }} type="button">
          Clear filters
        </button>
      </div>
    );
  } else {
    libraryContent = (
      <ul className={compactView ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
        {visibleRecipes?.map((recipe) => {
          const availability = pantryItems
            ? calculateRecipeAvailability(recipe, pantryItems)
            : null;

          return (
            <li key={recipe.id}>
              <RecipeCard
                id={recipe.id}
                name={recipe.name}
                imageUrl={recipe.imageUrl}
                timeMinutes={recipe.timeMinutes}
                label={recipe.mealType ?? undefined}
                ingredientCount={recipe.ingredients.length}
                description={recipe.description}
                availability={availability ? `${availability.available}/${availability.total} ingredients available` : !pantryError ? "Checking pantry availability..." : null}
                headingLevel="h2"
                compact={compactView}
                actions={<>
                  <button
                    aria-label={`${recipe.isFavorite ? "Remove" : "Add"} ${recipe.name} ${recipe.isFavorite ? "from" : "to"} favorites`}
                    aria-pressed={recipe.isFavorite}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#c5745a] hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5745a]"
                    disabled={favoritePendingIds.has(recipe.id)}
                    onClick={() => void handleFavoriteRecipe(recipe)}
                    title={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"}
                    type="button"
                  >
                    <FavoriteHeart className="h-6 w-6" filled={recipe.isFavorite} />
                  </button>
                  <Link
                    aria-label={`Edit ${recipe.name}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#35644f] transition-colors hover:bg-[#e8f1e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
                    href={`/recipes/${recipe.id}/edit`}
                    title="Edit"
                  >
                    <ActionIcon action="edit" className="h-5 w-5" />
                  </Link>
                  <button
                    aria-label={deletingId === recipe.id ? `Deleting ${recipe.name}` : `Delete ${recipe.name}`}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#9b4f40] transition-colors hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={deletingId === recipe.id}
                    onClick={() => void handleDeleteRecipe(recipe)}
                    title="Delete"
                    type="button"
                  >
                    {deletingId === recipe.id ? (
                      <span aria-hidden="true" className="text-lg leading-none">…</span>
                    ) : (
                      <ActionIcon action="delete" className="h-5 w-5" />
                    )}
                  </button>
                </>}
              />
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="pantry-page">
      <header className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div>
          <h1 className="pantry-page-title">
            Recipe book
          </h1>
        </div>

        {recipes !== null && recipes.length > 0 ? (
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <ImportRecipeDialog
              autoOpen={importRequested}
              onAutoOpened={() => setImportRequested(false)}
              onRecipeCreated={retry}
              triggerClassName="pantry-button-primary"
              triggerLabel="+ Import recipe"
            />
            <CreateRecipeDialog
              onRecipeCreated={retry}
              triggerClassName="pantry-button-secondary"
              triggerLabel="Add manually"
            />
          </div>
        ) : null}
      </header>

      <div className="pantry-page-content grid gap-4 pb-2 md:grid-cols-[minmax(0,1fr)_minmax(14rem,22rem)] md:items-end">
        {recipes !== null && recipes.length > 0 ? <div aria-label="Recipe view" className="flex gap-2 md:col-span-2" role="group">
          <button aria-label="List view" aria-pressed={!compactView} className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${!compactView ? "border-[#35644f] bg-[#e8f1e9] text-[#285843]" : "border-[#ded9cf] bg-white text-[#35644f] hover:bg-[#edf3ed]"}`} onClick={() => setCompactView(false)} title="List view" type="button">
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <button aria-label="Grid view" aria-pressed={compactView} className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${compactView ? "border-[#35644f] bg-[#e8f1e9] text-[#285843]" : "border-[#ded9cf] bg-white text-[#35644f] hover:bg-[#edf3ed]"}`} onClick={() => setCompactView(true)} title="Grid view" type="button">
            <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect height="7" rx="1" width="7" x="3" y="3" /><rect height="7" rx="1" width="7" x="14" y="3" /><rect height="7" rx="1" width="7" x="3" y="14" /><rect height="7" rx="1" width="7" x="14" y="14" /></svg>
          </button>
        </div> : null}
        <div aria-label="Filter recipes" className="flex flex-wrap gap-1" role="group">
          {(["all", ...mealTypes, "favorites"] as const).map((filter) => (
            <button aria-pressed={mealFilter === filter} className={`rounded-lg px-3 py-2 text-xs font-bold capitalize transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${mealFilter === filter ? "bg-[#e8f1e9] text-[#244a38]" : "text-[#69736b] hover:bg-[#f0eee8]"}`} key={filter} onClick={() => setMealFilter(filter)} type="button">{filter === "all" ? "All recipes" : filter}</button>
          ))}
          <button
            aria-pressed={readyOnly}
            className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${readyOnly ? "bg-[#e8f1e9] text-[#244a38]" : "text-[#69736b] hover:bg-[#f0eee8]"}`}
            disabled={!pantryItems}
            onClick={() => setReadyOnly((current) => !current)}
            type="button"
          >
            Ready to cook
          </button>
        </div>
        <div>
          <label className="sr-only" htmlFor="recipe-search">
            Search your recipes
          </label>
          <input
            className="h-11 w-full rounded-lg border border-[#d8d3c8] bg-white px-3 text-sm font-semibold text-[#24342b] outline-none placeholder:text-[#a0a69e] focus:border-[#35644f]"
            id="recipe-search"
            onChange={handleSearchChange}
            placeholder="Search your recipes"
            type="search"
            value={searchQuery}
          />
        </div>
        {pantryError ? (
          <div
            className="md:col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold text-[#8a6b2f]"
            role="alert"
          >
            <span>
              Pantry availability could not be loaded. Recipes are still
              available.
            </span>
            <button
              className="rounded-md text-[#35644f] underline decoration-[#b9c7b8] underline-offset-4 transition-colors hover:text-[#2d5644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
              onClick={retryPantry}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-3">
        {deleteError ? (
          <p
            className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
            role="alert"
          >
            {deleteError}
          </p>
        ) : null}
        {favoriteError ? <p className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800" role="alert">{favoriteError}</p> : null}
        {libraryContent}
      </div>
    </div>
  );
}
