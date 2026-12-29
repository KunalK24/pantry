"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import { isRecipeDetail, recipeImagePath, type RecipeDetail as RecipeDetailData } from "@pantry/shared/recipe";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import CookedMealAction from "@/components/CookedMealAction";
import FavoriteHeart from "@/components/FavoriteHeart";
import { RecipeIngredients, RecipeSource, RecipeSteps, sectionHeading } from "@/components/RecipeContents";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import ShareRecipeDialog from "@/components/friends/ShareRecipeDialog";
import { useRecipeAvailability } from "@/hooks/useRecipeAvailability";
import { addRecipeToGroceryList, listGroceryChoices, type GroceryListChoice } from "@/lib/recipe-grocery-handoff";
import { formatLocalDate, getLocalWeekStart } from "@/lib/week";

export const heroButton = "flex size-12 items-center justify-center rounded-full bg-[#fff4df] text-[#7d3422] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60";

export default function RecipeDetail({ recipeId }: { recipeId: string }) {
  const searchParams = useSearchParams();
  const source = searchParams.get("from");
  const backToPlanner = source === "meal-planner";
  const backToGroceryList = source === "grocery-list";
  const backHref = backToPlanner
    ? `/meal-planner?week=${encodeURIComponent(searchParams.get("week") ?? formatLocalDate(getLocalWeekStart()))}`
    : backToGroceryList
      ? `/grocery-list?listId=${encodeURIComponent(searchParams.get("listId") ?? "")}`
      : "/recipes";
  const backLabel = backToPlanner ? "meal planner" : backToGroceryList ? "grocery list" : "recipe book";
  const [recipe, setRecipe] = useState<RecipeDetailData | null>(() => peekClientCache(`/api/recipes/${recipeId}`, isRecipeDetail));
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [favoritePending, setFavoritePending] = useState(false);
  const favoritePendingRef = useRef(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [groceryPending, setGroceryPending] = useState(false);
  const groceryPendingRef = useRef(false);
  const [groceryChoices, setGroceryChoices] = useState<GroceryListChoice[] | null>(null);
  const [selectedGroceryListId, setSelectedGroceryListId] = useState("");
  const [groceryMessage, setGroceryMessage] = useState<string | null>(null);
  const [groceryError, setGroceryError] = useState<string | null>(null);
  const [savedGroceryListId, setSavedGroceryListId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const pantry = useRecipeAvailability(recipeId);
  const availability = pantry.ingredients;

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecipe() {
      try {
        const response = await clientFetch(`/api/recipes/${recipeId}`, { signal: controller.signal });
        const payload: unknown = await response.json().catch(() => null);

        if (response.status === 404) {
          setRecipe(null);
          setError("Recipe not found.");
          return;
        }

        if (!response.ok || !isRecipeDetail(payload)) {
          throw new Error("Unable to load this recipe. Please try again.");
        }

        setRecipe(payload);
        setError(null);
      } catch (requestError) {
        if (requestError instanceof DOMException && requestError.name === "AbortError") {
          return;
        }
        setError("Unable to load this recipe. Please try again.");
      }
    }

    void loadRecipe();
    return () => controller.abort();
  }, [recipeId, requestNumber]);

  function retry() {
    setError(null);
    invalidateClientCache(["/api/recipes/"]);
    setRequestNumber((current) => current + 1);
  }

  async function handleFavorite() {
    if (!recipe || favoritePendingRef.current) {
      return;
    }
    favoritePendingRef.current = true;
    setFavoritePending(true);
    setFavoriteError(null);
    setRecipe((current) => current ? { ...current, isFavorite: !recipe.isFavorite } : null);
    try {
      const response = await clientFetch(`/api/recipes/${recipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: !recipe.isFavorite }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isRecipeDetail(payload)) {
        throw new Error("Unable to update favorite. Please try again.");
      }
      setRecipe(payload);
    } catch (error) {
      setRecipe((current) => current ? { ...current, isFavorite: recipe.isFavorite } : null);
      setFavoriteError(error instanceof Error ? error.message : "Unable to update favorite. Please try again.");
    } finally {
      favoritePendingRef.current = false;
      setFavoritePending(false);
    }
  }

  async function saveToGroceryList(listId: string) {
    if (!recipe || groceryPendingRef.current) { return; }
    groceryPendingRef.current = true;
    setGroceryPending(true);
    setGroceryError(null);
    setGroceryMessage(null);
    try {
      const saved = await addRecipeToGroceryList(recipe.id, listId);
      setGroceryChoices(null);
      setSavedGroceryListId(saved.id);
      setGroceryMessage(`${recipe.name} was added to ${saved.name}.`);
    } catch (caught) {
      setGroceryError(caught instanceof Error ? caught.message : "Unable to add this recipe. Please try again.");
    } finally {
      groceryPendingRef.current = false;
      setGroceryPending(false);
    }
  }

  async function handleAddToGroceryList() {
    if (!recipe || groceryPendingRef.current) { return; }
    groceryPendingRef.current = true;
    setGroceryPending(true);
    setGroceryError(null);
    setGroceryMessage(null);
    try {
      const choices = await listGroceryChoices();
      if (choices.length === 0) {
        setGroceryChoices([]);
      } else if (choices.length === 1) {
        groceryPendingRef.current = false;
        setGroceryPending(false);
        await saveToGroceryList(choices[0].id);
      } else {
        setGroceryChoices(choices);
        setSelectedGroceryListId(choices[0].id);
      }
    } catch (caught) {
      setGroceryError(caught instanceof Error ? caught.message : "Unable to load grocery lists. Please try again.");
    } finally {
      groceryPendingRef.current = false;
      setGroceryPending(false);
    }
  }

  return (
    <div className="pantry-page">
      <Link className="mt-5 inline-flex rounded-lg text-sm font-bold text-[#35644f] max-sm:-mb-2 max-sm:mt-3 max-sm:py-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={backHref}>
        ← Back to {backLabel}
      </Link>

      {error ? (
        <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-5 py-5" role="alert">
          <p className="font-semibold text-red-800">{error}</p>
          {error !== "Recipe not found." ? (
            <button className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800" onClick={retry} type="button">Try again</button>
          ) : null}
        </div>
      ) : recipe === null ? (
        <p className="pantry-loading mt-6" role="status">Loading recipe...</p>
      ) : (
        <article>
          <header className="mt-4 overflow-hidden rounded-[2rem] bg-[#a04d38] text-white lg:grid lg:grid-cols-[1.1fr_1fr]">
            {recipe.imageUrl ? (
              <Image alt={recipe.name} className="aspect-[16/10] h-full max-h-[32rem] w-full object-cover lg:order-last" height={675} src={recipeImagePath(recipe) ?? recipe.imageUrl} unoptimized width={1200} />
            ) : (
              <RecipeThumbnail className="aspect-[16/8] h-full w-full rounded-none! lg:order-last lg:aspect-[16/10]" id={recipe.id} name={recipe.name} />
            )}
            <div className="flex flex-col justify-between gap-6 p-6 sm:p-9">
              <div>
                {recipe.mealType || recipe.timeMinutes !== null || recipe.servings !== null ? <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">{recipe.mealType ? <span className="capitalize">{recipe.mealType}</span> : null}{recipe.timeMinutes !== null ? <span>{recipe.timeMinutes} min</span> : null}{recipe.servings !== null ? <span>Serves {recipe.servings}</span> : null}</p> : null}
                <h1 className="pantry-page-title text-white! [overflow-wrap:anywhere]">{recipe.name}</h1>
                {recipe.description ? <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-7 sm:text-lg">{recipe.description}</p> : null}
                {recipe.savedFromName ? <p className="mt-3 text-sm font-semibold">Saved from {recipe.savedFromName}. Your changes stay in your copy.</p> : null}
                <RecipeSource className="mt-3 text-sm font-semibold" sourceUrl={recipe.sourceUrl} />
              </div>
              <div className="flex items-center gap-2">
                <button aria-label={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={recipe.isFavorite} className={heroButton} disabled={favoritePending} onClick={() => void handleFavorite()} type="button"><FavoriteHeart className="h-6 w-6" filled={recipe.isFavorite} /></button>
                <Link aria-label={`Edit ${recipe.name}`} className={heroButton} href={`/recipes/${recipe.id}/edit`} title="Edit recipe"><ActionIcon action="edit" className="h-5 w-5" /></Link>
                <button aria-label={`Share ${recipe.name}`} className={heroButton} onClick={() => setSharing(true)} title="Share recipe" type="button"><ActionIcon action="friends" className="h-5 w-5" /></button>
                {recipe.isShared ? <span className="ml-1 text-sm font-bold">Shown to friends</span> : null}
              </div>
            </div>
          </header>
          {sharing ? <ShareRecipeDialog onChange={(isShared) => setRecipe((current) => current ? { ...current, isShared } : null)} onClose={() => setSharing(false)} recipe={recipe} /> : null}
          {favoriteError ? <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800" role="alert">{favoriteError}</p> : null}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link className="pantry-button-primary max-sm:w-full" href={`/meal-planner?week=${formatLocalDate(getLocalWeekStart())}&recipeId=${encodeURIComponent(recipe.id)}`}>Plan this recipe</Link>
            <button className="pantry-button-secondary max-sm:w-full" disabled={groceryPending} onClick={() => void handleAddToGroceryList()} type="button">{groceryPending ? "Adding..." : "Add ingredients to Grocery List"}</button>
          </div>
          {groceryChoices?.length === 0 ? <p className="mt-3 text-sm text-[#6f7a71]">Create a <Link className="font-bold text-[#35644f] underline" href="/grocery-list">grocery list</Link> first, then add this recipe.</p> : null}
          {groceryChoices && groceryChoices.length > 1 ? <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-[#e2e4da] bg-white p-4"><label className="min-w-48 flex-1 text-sm font-bold text-[#344b3a]" htmlFor="recipe-grocery-list-choice">Choose a grocery list<select className="mt-2 block h-11 w-full rounded-lg border border-[#d8d3c8] bg-white px-3 text-sm font-normal" disabled={groceryPending} id="recipe-grocery-list-choice" onChange={(event) => setSelectedGroceryListId(event.target.value)} value={selectedGroceryListId}>{groceryChoices.map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}</select></label><button className="pantry-button-primary" disabled={groceryPending || !selectedGroceryListId} onClick={() => void saveToGroceryList(selectedGroceryListId)} type="button">Add to list</button><button className="min-h-11 px-2 text-sm font-bold text-[#69766c]" onClick={() => setGroceryChoices(null)} type="button">Cancel</button></div> : null}
          {groceryError ? <p className="mt-3 text-sm font-semibold text-red-800" role="alert">{groceryError}</p> : null}
          {groceryMessage ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e2e4da] bg-white p-4" role="status">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e8f0e8] font-bold text-[#35644f]">✓</span>
                <p className="text-sm font-semibold text-[#344b3a]">{groceryMessage}</p>
              </div>
              {savedGroceryListId ? (
                <Link className="pantry-button-primary" href={`/grocery-list?listId=${encodeURIComponent(savedGroceryListId)}`}>
                  View list →
                </Link>
              ) : null}
            </div>
          ) : null}

          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
            <section aria-labelledby="recipe-ingredients" className="h-fit rounded-[1.75rem] bg-[#f4ead0] p-5 sm:p-7">
              <h2 className={sectionHeading} id="recipe-ingredients">Ingredients</h2>
              {pantry.error ? (
                <p className="mt-3 text-xs font-semibold text-[#8a6b2f]" role="alert">
                  Pantry availability could not be refreshed. <button className="underline" onClick={pantry.retry} type="button">Try again</button>
                </p>
              ) : !pantry.ingredients ? (
                <p className="mt-3 text-xs font-semibold text-[#69736b]" role="status">Checking pantry availability...</p>
              ) : null}
              <RecipeIngredients availability={availability} ingredients={recipe.ingredients} />
            </section>
            <section aria-labelledby="recipe-instructions">
              <h2 className={sectionHeading} id="recipe-instructions">Instructions</h2>
              <RecipeSteps steps={recipe.instructions} />
              <div className="mt-10 rounded-[1.75rem] bg-[#cfdccb] p-5 sm:p-7">
                <p className="mb-3 text-base text-[#34463a]">Finished cooking? Take what you used out of your pantry.</p>
                <CookedMealAction key={recipe.id} onPantryChange={pantry.retry} recipeId={recipe.id} recipeName={recipe.name} />
              </div>
            </section>
          </div>
        </article>
      )}
    </div>
  );
}
