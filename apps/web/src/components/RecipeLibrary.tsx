"use client";

import { clientFetch } from "@/lib/client-cache";

import { isRecipeSummaryPage, recipeImagePath, recipeMealTypes, type RecipeMealType, type RecipeSummary, type RecipeSummaryPage } from "@pantry/shared/recipe";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";

import ActionIcon from "@/components/ActionIcon";
import CreateRecipeDialog from "@/components/CreateRecipeDialog";
import FavoriteHeart from "@/components/FavoriteHeart";
import ImportRecipeDialog from "@/components/ImportRecipeDialog";
import LoadMore from "@/components/LoadMore";
import RecipeCard from "@/components/RecipeCard";
import { EmptyShelf, ShelfHeader } from "@/components/Shelf";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagedList } from "@/hooks/usePagedList";

const PAGE_SIZE = 24;
const BASE_PATH = "/api/recipes?view=summary";
const filterChip = "min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";
const chipOn = "border-[#1d4435] bg-[#1d4435] text-[#fff4df]";
const chipOff = "border-[#cfc9ba] bg-white text-[#425347] hover:bg-[#edf3ed]";

type MealFilter = "all" | "favorites" | "shared" | RecipeMealType;

const recipesOf = (page: RecipeSummaryPage) => page.recipes;

export function recipeListPath(searchQuery: string, mealFilter: MealFilter, readyOnly: boolean) {
  const query = searchQuery.trim();
  return [
    BASE_PATH,
    query && `q=${encodeURIComponent(query)}`,
    mealFilter === "favorites" ? "favorite=true" : mealFilter === "shared" ? "shared=true" : mealFilter !== "all" && `mealType=${mealFilter}`,
    readyOnly && "ready=true",
  ].filter(Boolean).join("&");
}

/** `sides` switches between your recipes and friends'. */
export default function RecipeLibrary({ sides, initialFilter = "all" }: { sides?: ReactNode; initialFilter?: MealFilter }) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mealFilter, setMealFilter] = useState<MealFilter>(initialFilter);
  const [readyOnly, setReadyOnly] = useState(false);
  const [compactView, setCompactView] = useState(true);
  const [importRequested, setImportRequested] = useState(false);
  const [favoritePendingIds, setFavoritePendingIds] = useState<Set<string>>(() => new Set());
  const favoritePendingRef = useRef(new Set<string>());
  const [favoriteError, setFavoriteError] = useState<string | null>(null);

  const settledQuery = useDebouncedValue(searchQuery);
  const path = recipeListPath(settledQuery, mealFilter, readyOnly);
  const list = usePagedList({ path, pageSize: PAGE_SIZE, isPage: isRecipeSummaryPage, itemsOf: recipesOf, cachePrefix: "/api/recipes" });
  const recipes = list.latest ? list.items : null;
  const isLibraryEmpty = path === BASE_PATH && !list.isRefreshing && recipes?.length === 0;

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

  function updateRecipe(id: string, update: (recipe: RecipeSummary) => RecipeSummary) {
    list.updatePages((page) => ({ ...page, recipes: page.recipes.map((recipe) => recipe.id === id ? update(recipe) : recipe) }));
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

      list.updatePages((page) => ({ ...page, recipes: page.recipes.filter(({ id }) => id !== recipe.id) }));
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
    updateRecipe(recipe.id, (item) => ({ ...item, isFavorite: !recipe.isFavorite }));
    try {
      const response = await clientFetch(`/api/recipes/${recipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: !recipe.isFavorite }),
      });
      if (!response.ok) {
        throw new Error("Unable to update favorite. Please try again.");
      }
    } catch (error) {
      updateRecipe(recipe.id, (item) => ({ ...item, isFavorite: recipe.isFavorite }));
      setFavoriteError(error instanceof Error ? error.message : "Unable to update favorite. Please try again.");
    } finally {
      favoritePendingRef.current.delete(recipe.id);
      setFavoritePendingIds(new Set(favoritePendingRef.current));
    }
  }

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    setSearchQuery(event.target.value);
  }

  let libraryContent;

  if (list.hasError) {
    libraryContent = (
      <div
        className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4"
        role="alert"
      >
        <p className="text-sm font-semibold text-red-800">Unable to load your recipes. Please try again.</p>
        <button
          className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
          onClick={list.reload}
          type="button"
        >
          Try again
        </button>
        {(!recipes || recipes.length === 0) ? (
          <div className="mt-3">
            <ImportRecipeDialog
              autoOpen={importRequested}
              onAutoOpened={() => setImportRequested(false)}
              onRecipeCreated={list.reload}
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
  } else if (isLibraryEmpty) {
    libraryContent = (
      <EmptyShelf foods={["books", "bowl", "basil"]} title="Your recipe book is ready.">
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#6f7a71]">
          Create a recipe manually or import one from text, a URL, or an image.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <ImportRecipeDialog autoOpen={importRequested} onAutoOpened={() => setImportRequested(false)} onRecipeCreated={list.reload} triggerClassName="pantry-button-primary" triggerLabel="+ Import recipe" />
          <CreateRecipeDialog onRecipeCreated={list.reload} triggerClassName="pantry-button-secondary" triggerLabel="Add manually" />
        </div>
      </EmptyShelf>
    );
  } else if (recipes.length === 0 && !list.isRefreshing) {
    const hasSharedNone = mealFilter === "shared" && !readyOnly && !settledQuery.trim();
    libraryContent = (
      <EmptyShelf foods={["jar"]} title={hasSharedNone ? "Nothing shared yet." : "No recipes found."}>
        <p className="mt-3 text-sm text-[#6f7a71]">
          {hasSharedNone ? "Open a recipe and turn on “Share with friends”." : "Try another filter or search by recipe name, description, or ingredient."}
        </p>
        <button className="mt-4 rounded-lg px-3 py-2 text-sm font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" onClick={() => { setSearchQuery(""); setMealFilter("all"); setReadyOnly(false); }} type="button">
          Clear filters
        </button>
      </EmptyShelf>
    );
  } else {
    libraryContent = (<>
      <ul aria-busy={list.isRefreshing} className={compactView ? "grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3" : "space-y-3 sm:space-y-4"}>
        {recipes.map((recipe) => {
          return (
            <li key={recipe.id}>
              <RecipeCard
                id={recipe.id}
                name={recipe.name}
                imageUrl={recipeImagePath(recipe, "thumb")}
                timeMinutes={recipe.timeMinutes}
                label={recipe.mealType ?? undefined}
                ingredientCount={recipe.ingredientCount}
                description={recipe.description}
                availability={recipe.availability.isReady ? "Ready to cook" : `${recipe.availability.available}/${recipe.availability.total} on hand`}
                isReady={recipe.availability.isReady}
                assumed={recipe.availability.assumed}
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
      {list.hasMore ? <LoadMore onLoadMore={list.loadMore} state={list.moreState} /> : null}
    </>);
  }

  return (
    <div className="pantry-page">
      <ShelfHeader
        actions={recipes !== null && !isLibraryEmpty ? <>
          <ImportRecipeDialog
            autoOpen={importRequested}
            onAutoOpened={() => setImportRequested(false)}
            onRecipeCreated={list.reload}
            triggerClassName="pantry-button-primary"
            triggerLabel="+ Import recipe"
          />
          <CreateRecipeDialog
            onRecipeCreated={list.reload}
            triggerClassName="pantry-button-secondary"
            triggerLabel="Add manually"
          />
        </> : recipes === null ? <>
          {/* Keeps the buttons' space while recipes load, so the page does not jump. */}
          <span aria-hidden="true" className="pantry-button-primary invisible">+ Import recipe</span>
          <span aria-hidden="true" className="pantry-button-secondary invisible">Add manually</span>
        </> : undefined}
        title="Recipe book"
        tone="recipes"
      />

      <div className="pantry-page-content space-y-4 pb-2">
        {sides}
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 sm:max-w-md">
            <label className="sr-only" htmlFor="recipe-search">
              Search your recipes
            </label>
            <input
              className="h-12 w-full rounded-full border border-[#cfc9ba] bg-white px-5 text-sm font-semibold text-[#1c2c24] outline-none placeholder:text-[#69766c] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20"
              id="recipe-search"
              onChange={handleSearchChange}
              placeholder="Search Recipes"
              type="search"
              value={searchQuery}
            />
          </div>
          {recipes !== null && !isLibraryEmpty ? <div aria-label="Recipe view" className="ml-auto flex gap-1" role="group">
            <button aria-label="Grid view" aria-pressed={compactView} className={`flex size-11 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${compactView ? "bg-[#1d4435] text-[#fff4df]" : "text-[#35644f] hover:bg-[#edf3ed]"}`} onClick={() => setCompactView(true)} title="Grid view" type="button">
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><rect height="7" rx="1" width="7" x="3" y="3" /><rect height="7" rx="1" width="7" x="14" y="3" /><rect height="7" rx="1" width="7" x="3" y="14" /><rect height="7" rx="1" width="7" x="14" y="14" /></svg>
            </button>
            <button aria-label="List view" aria-pressed={!compactView} className={`flex size-11 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${!compactView ? "bg-[#1d4435] text-[#fff4df]" : "text-[#35644f] hover:bg-[#edf3ed]"}`} onClick={() => setCompactView(false)} title="List view" type="button">
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
          </div> : null}
        </div>
        {/* On a phone the filters are one sideways-scrolling row. */}
        <div aria-label="Filter recipes" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group">
          {(["all", ...recipeMealTypes, "favorites", "shared"] as const).map((filter) => (
            <button aria-pressed={mealFilter === filter} className={`${filterChip} ${filter === "shared" ? "" : "capitalize"} ${mealFilter === filter ? chipOn : chipOff}`} key={filter} onClick={() => setMealFilter(filter)} type="button">{filter === "all" ? "All recipes" : filter === "shared" ? "Shared with friends" : filter}</button>
          ))}
          <button aria-pressed={readyOnly} className={`${filterChip} ${readyOnly ? "border-[#ecc068] bg-[#ecc068] text-[#1c2c24]" : chipOff}`} onClick={() => setReadyOnly((current) => !current)} type="button">Ready to cook</button>
        </div>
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
