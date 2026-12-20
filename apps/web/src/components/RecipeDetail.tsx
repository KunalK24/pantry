"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import CookedMealAction from "@/components/CookedMealAction";
import FavoriteHeart from "@/components/FavoriteHeart";
import IngredientAvailabilityNote from "@/components/IngredientAvailabilityNote";
import { usePantryAvailability } from "@/hooks/usePantryAvailability";
import { calculateIngredientAvailability } from "@/lib/grocery-list";
import { addRecipeToGroceryList, listGroceryChoices, type GroceryListChoice } from "@/lib/recipe-grocery-handoff";
import { formatLocalDate, getLocalWeekStart } from "@/lib/week";

type Recipe = {
  id: string;
  name: string;
  description: string | null;
  instructions: string[];
  imageUrl: string | null;
  mealType: "breakfast" | "lunch" | "dinner" | "snack" | "dessert" | null;
  timeMinutes: number | null;
  servings: number | null;
  isFavorite: boolean;
  ingredients: Array<{
    name: string;
    quantity: string | null;
    unit: string | null;
  }>;
};

const ABBREVIATED_UNITS: Readonly<Record<string, string>> = {
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  ounce: "oz",
  ounces: "oz",
  pound: "lb",
  pounds: "lb",
  gram: "g",
  grams: "g",
  kilogram: "kg",
  kilograms: "kg",
  milliliter: "ml",
  milliliters: "ml",
  liter: "L",
  liters: "L",
};

function displayIngredientAmount(ingredient: Recipe["ingredients"][number]): string {
  const unit = ingredient.unit?.trim() ?? "";
  return [ingredient.quantity?.trim(), ABBREVIATED_UNITS[unit.toLowerCase()] ?? unit]
    .filter(Boolean)
    .join(" ");
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isRecipe(value: unknown): value is Recipe {
  return (
    typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "name" in value && typeof value.name === "string" &&
    "description" in value && isNullableString(value.description) &&
    "instructions" in value && Array.isArray(value.instructions) && value.instructions.every((step) => typeof step === "string") &&
    "imageUrl" in value && isNullableString(value.imageUrl) &&
    "mealType" in value && (value.mealType === null || ["breakfast", "lunch", "dinner", "snack", "dessert"].includes(value.mealType as string)) &&
    "timeMinutes" in value && (value.timeMinutes === null || (typeof value.timeMinutes === "number" && Number.isSafeInteger(value.timeMinutes) && value.timeMinutes > 0)) &&
    "servings" in value && (value.servings === null || (typeof value.servings === "number" && Number.isSafeInteger(value.servings) && value.servings >= 1 && value.servings <= 10_000)) &&
    "isFavorite" in value && typeof value.isFavorite === "boolean" &&
    "ingredients" in value && Array.isArray(value.ingredients) &&
    value.ingredients.every((ingredient) =>
      typeof ingredient === "object" && ingredient !== null &&
      "name" in ingredient && typeof ingredient.name === "string" &&
      "quantity" in ingredient && isNullableString(ingredient.quantity) &&
      "unit" in ingredient && isNullableString(ingredient.unit),
    )
  );
}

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
  const [recipe, setRecipe] = useState<Recipe | null>(() => peekClientCache(`/api/recipes/${recipeId}`, isRecipe));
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
  const pantry = usePantryAvailability();
  const availability = recipe && pantry.items
    ? calculateIngredientAvailability(recipe, pantry.items)
    : null;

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

        if (!response.ok || !isRecipe(payload)) {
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
      if (!response.ok || !isRecipe(payload)) {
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
      <Link className="inline-flex rounded-lg text-sm font-bold text-[#35644f] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={backHref}>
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
          <header className="mt-8">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:gap-4">
              <h1 className="pantry-page-title min-w-0 [overflow-wrap:anywhere]">{recipe.name}</h1>
              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <button aria-label={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={recipe.isFavorite} className="flex min-h-12 min-w-12 items-center justify-center rounded-lg text-[#c5745a] hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5745a]" disabled={favoritePending} onClick={() => void handleFavorite()} type="button"><FavoriteHeart className="h-7 w-7" filled={recipe.isFavorite} /></button>
                <Link aria-label={`Edit ${recipe.name}`} className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-[#d9d4c9] bg-white text-[#35644f] transition-colors hover:bg-[#f4f1e8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={`/recipes/${recipe.id}/edit`} title="Edit recipe"><ActionIcon action="edit" className="h-6 w-6" /></Link>
              </div>
            </div>
            {recipe.description ? <p className="mt-4 max-w-2xl whitespace-pre-line text-lg leading-7 text-[#6f7a71]">{recipe.description}</p> : null}
          </header>
          {recipe.mealType || recipe.timeMinutes !== null || recipe.servings !== null ? <p className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-[#69736b]">{recipe.mealType ? <span className="capitalize text-[#c5745a]">{recipe.mealType}</span> : null}{recipe.timeMinutes !== null ? <span>◷ {recipe.timeMinutes} min</span> : null}{recipe.servings !== null ? <span>Serves {recipe.servings}</span> : null}</p> : null}
          {favoriteError ? <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800" role="alert">{favoriteError}</p> : null}

          <div className="mt-6 flex flex-wrap gap-3">
            <Link className="pantry-button-primary" href={`/meal-planner?week=${formatLocalDate(getLocalWeekStart())}&recipeId=${encodeURIComponent(recipe.id)}`}>Plan this recipe</Link>
            <button className="pantry-button-secondary" disabled={groceryPending} onClick={() => void handleAddToGroceryList()} type="button">{groceryPending ? "Adding..." : "Add ingredients to Grocery List"}</button>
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

          {recipe.imageUrl ? (
            <Image alt={recipe.name} className="mt-8 aspect-[16/9] max-h-[32rem] w-full rounded-2xl object-cover" height={675} src={recipe.imageUrl} unoptimized width={1200} />
          ) : null}

          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
            <section aria-labelledby="recipe-ingredients">
              <h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="recipe-ingredients">Ingredients</h2>
              {pantry.error ? (
                <p className="mt-3 text-xs font-semibold text-[#8a6b2f]" role="alert">
                  Pantry availability could not be refreshed. <button className="underline" onClick={pantry.retry} type="button">Try again</button>
                </p>
              ) : !pantry.items ? (
                <p className="mt-3 text-xs font-semibold text-[#69736b]" role="status">Checking pantry availability...</p>
              ) : null}
              {recipe.ingredients.length ? (
                <ul className="mt-4 divide-y divide-[#e5e1d8] border-y border-[#e5e1d8]">
                  {recipe.ingredients.map((ingredient, index) => {
                    const amount = displayIngredientAmount(ingredient);
                    return (
                      <li className="py-3 text-sm leading-6" key={`${ingredient.name}-${index}`}>
                        {amount ? <><span className="font-semibold text-[#35644f]">{amount}</span>{" "}</> : null}
                        {ingredient.name}
                        {availability?.[index] ? (
                          <span className="mt-1 block"><IngredientAvailabilityNote row={availability[index]} /></span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-4 text-sm text-[#6f7a71]">No ingredients added.</p>}
            </section>
            <section aria-labelledby="recipe-instructions">
              <h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="recipe-instructions">Instructions</h2>
              {recipe.instructions.length ? (
                <ol className="mt-4 list-decimal space-y-4 pl-6 text-base leading-8 text-[#34463a] marker:font-bold marker:text-[#35644f]">
                  {recipe.instructions.map((step, index) => (
                    <li className="whitespace-pre-wrap pl-2" key={index}>{step}</li>
                  ))}
                </ol>
              ) : <p className="mt-4 text-sm text-[#6f7a71]">No instructions added.</p>}
              <div className="mt-8 border-t border-[#e5e1d8] pt-6">
                <p className="mb-3 text-sm text-[#6f7a71]">Finished cooking? Take what you used out of your pantry.</p>
                <CookedMealAction key={recipe.id} onPantryChange={pantry.retry} recipeId={recipe.id} recipeName={recipe.name} />
              </div>
            </section>
          </div>
        </article>
      )}
    </div>
  );
}
