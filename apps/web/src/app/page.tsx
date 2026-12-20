"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import Link from "next/link";
import { useEffect, useState } from "react";

import CookedMealAction from "@/components/CookedMealAction";
import RecipeCard from "@/components/RecipeCard";
import SignedInShell from "@/components/SignedInShell";
import { mealSlotLabel, type MealSlot } from "@/lib/meal-slots";
import { formatLocalDate, getLocalWeekStart } from "@/lib/week";

type Recommendation = { recipeId: string; name: string; pantryCoveredNames: string[]; missingNames: string[]; total: number };
type Recipe = { id: string; name: string; imageUrl: string | null; timeMinutes: number | null };
type PantryItem = { id: string; name: string; quantity: string | null; unit: string | null; expiresOn: string | null };
type GroceryList = { id: string; name: string; itemCount: number };
type PlannedMeal = { recipeId: string; dayOffset: number; position: number; mealSlot: MealSlot | null; plannedServings: number | null; cookedMealId: string | null };
type AvailabilityRow = { name: string; status: "full" | "partial" | "missing" | "unknown" };
type HomeData = {
  discovery: { pantryCount: number; recipeCount: number; recommendations: Recommendation[]; ingredientAvailabilityByRecipe: Record<string, AvailabilityRow[]> } | null;
  recipes: Recipe[];
  pantryItems: PantryItem[];
  todayMeals: PlannedMeal[] | null;
  groceryList: GroceryList | null;
  errors: string[];
};

async function getJson(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await clientFetch(path, { signal });
  if (!response.ok) { throw new Error(`Unable to load ${path}`); }
  return response.json();
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function dateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

function availabilitySummary(rows: AvailabilityRow[] | undefined) {
  if (!rows?.length) { return "Availability needs review"; }
  if (rows.every((row) => row.status === "full")) { return "Ready to cook · ingredients on hand"; }
  const needed = rows.filter((row) => row.status === "partial" || row.status === "missing").length;
  if (needed) { return `Need ${needed} ${needed === 1 ? "ingredient" : "ingredients"}`; }
  const unknown = rows.filter((row) => row.status === "unknown").length;
  return `${unknown} ${unknown === 1 ? "amount needs" : "amounts need"} review`;
}

function toHomeData(results: [PromiseSettledResult<unknown>, PromiseSettledResult<unknown>, PromiseSettledResult<unknown>, PromiseSettledResult<unknown>, PromiseSettledResult<unknown>]): HomeData {
  const [discoveryResult, recipesResult, pantryResult, planResult, listsResult] = results;
  const discoveryPayload = discoveryResult.status === "fulfilled" ? record(discoveryResult.value) : null;
  const recipesPayload = recipesResult.status === "fulfilled" ? record(recipesResult.value) : null;
  const pantryPayload = pantryResult.status === "fulfilled" ? record(pantryResult.value) : null;
  const planPayload = planResult.status === "fulfilled" ? record(planResult.value) : null;
  const listsPayload = listsResult.status === "fulfilled" ? record(listsResult.value) : null;
  const errors = [
    discoveryResult.status === "rejected" && "Recipe matches could not load.",
    recipesResult.status === "rejected" && "Recipe pictures could not load.",
    pantryResult.status === "rejected" && "Expiring pantry items could not load.",
    planResult.status === "rejected" && "Meal plan could not load.",
    listsResult.status === "rejected" && "Grocery lists could not load.",
  ].filter((message): message is string => Boolean(message));
  const plan = record(planPayload?.plan);
  const rawAvailability = record(discoveryPayload?.ingredientAvailabilityByRecipe);
  const ingredientAvailabilityByRecipe: Record<string, AvailabilityRow[]> = {};
  for (const [recipeId, rows] of Object.entries(rawAvailability ?? {})) {
    if (!Array.isArray(rows)) { continue; }
    ingredientAvailabilityByRecipe[recipeId] = rows.filter((row): row is AvailabilityRow => {
      const value = record(row);
      return !!value && typeof value.name === "string" &&
        (value.status === "full" || value.status === "partial" || value.status === "missing" || value.status === "unknown");
    });
  }
  const todayOffset = (new Date().getDay() + 6) % 7;
  const planMeals = list(plan?.meals);
  return {
    discovery: discoveryPayload ? {
      pantryCount: typeof discoveryPayload.pantryCount === "number" ? discoveryPayload.pantryCount : 0,
      recipeCount: typeof discoveryPayload.recipeCount === "number" ? discoveryPayload.recipeCount : 0,
      recommendations: list(discoveryPayload.recommendations).filter((item): item is Recommendation => {
        const value = record(item);
        return !!value && typeof value.recipeId === "string" && typeof value.name === "string" && Array.isArray(value.pantryCoveredNames) && Array.isArray(value.missingNames) && typeof value.total === "number";
      }),
      ingredientAvailabilityByRecipe,
    } : null,
    recipes: list(recipesPayload?.recipes).filter((item): item is Recipe => {
      const value = record(item);
      return !!value && typeof value.id === "string" && typeof value.name === "string" && (typeof value.imageUrl === "string" || value.imageUrl === null) && (typeof value.timeMinutes === "number" || value.timeMinutes === null);
    }),
    pantryItems: list(pantryPayload?.items).filter((item): item is PantryItem => {
      const value = record(item);
      return !!value && typeof value.id === "string" && typeof value.name === "string" && (typeof value.quantity === "string" || value.quantity === null) && (typeof value.unit === "string" || value.unit === null) && (typeof value.expiresOn === "string" || value.expiresOn === null);
    }),
    todayMeals: planPayload ? planMeals.filter((meal): meal is PlannedMeal => {
      const value = record(meal);
      return !!value && typeof value.recipeId === "string" && value.dayOffset === todayOffset &&
        typeof value.position === "number" &&
        (value.plannedServings === null || typeof value.plannedServings === "number") &&
        (value.cookedMealId === null || typeof value.cookedMealId === "string") &&
        (value.mealSlot === null || value.mealSlot === "breakfast" || value.mealSlot === "lunch" || value.mealSlot === "dinner" || value.mealSlot === "snacks");
    }).sort((a, b) => {
      const order = (slot: MealSlot | null) => slot === "breakfast" ? 0 : slot === "lunch" ? 1 : slot === "dinner" ? 2 : slot === "snacks" ? 3 : 4;
      return order(a.mealSlot) - order(b.mealSlot) || a.position - b.position;
    }) : null,
    groceryList: (list(listsPayload?.lists).find((item) => {
      const value = record(item);
      return !!value && typeof value.id === "string" && typeof value.name === "string" && typeof value.itemCount === "number";
    }) ?? null) as GroceryList | null,
    errors,
  };
}

function cachedHomeData(): HomeData | null {
  const week = formatLocalDate(getLocalWeekStart());
  const read = (path: string) => peekClientCache(path, (value): value is object => record(value) !== null);
  const discovery = read("/api/recipe-recommendations");
  const recipes = read("/api/recipes");
  const pantry = read("/api/pantry-items");
  const plan = read(`/api/weekly-plans/${week}`);
  const lists = read("/api/grocery-lists");
  if (!discovery || !recipes || !pantry || !plan || !lists) {
    return null;
  }
  return toHomeData([
    { status: "fulfilled", value: discovery },
    { status: "fulfilled", value: recipes },
    { status: "fulfilled", value: pantry },
    { status: "fulfilled", value: plan },
    { status: "fulfilled", value: lists },
  ]);
}

export default function Home() {
  const [data, setData] = useState<HomeData | null>(cachedHomeData);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const week = formatLocalDate(getLocalWeekStart());
    void Promise.allSettled([
      getJson("/api/recipe-recommendations", controller.signal),
      getJson("/api/recipes", controller.signal),
      getJson("/api/pantry-items", controller.signal),
      getJson(`/api/weekly-plans/${week}`, controller.signal),
      getJson("/api/grocery-lists", controller.signal),
    ]).then((results) => {
      if (controller.signal.aborted) { return; }
      setData((current) => {
        const next = toHomeData(results);
        if (!current) {
          return next;
        }
        return {
          ...next,
          discovery: results[0].status === "rejected" ? current.discovery : next.discovery,
          recipes: results[1].status === "rejected" ? current.recipes : next.recipes,
          pantryItems: results[2].status === "rejected" ? current.pantryItems : next.pantryItems,
          todayMeals: results[3].status === "rejected" ? current.todayMeals : next.todayMeals,
          groceryList: results[4].status === "rejected" ? current.groceryList : next.groceryList,
        };
      });
    });
    return () => controller.abort();
  }, [reload]);

  const today = new Date();
  const todayKey = formatLocalDate(today);
  const cutoffKey = formatLocalDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3));
  const expiring = data?.pantryItems.filter((item) => item.expiresOn && item.expiresOn <= cutoffKey).sort((a, b) => (a.expiresOn ?? "").localeCompare(b.expiresOn ?? "")).slice(0, 6) ?? [];
  const recipeById = new Map(data?.recipes.map((recipe) => [recipe.id, recipe]));
  const todayRecipeIds = new Set(data?.todayMeals?.map((meal) => meal.recipeId) ?? []);
  const recommendations = data?.discovery?.recommendations.filter((match) => !todayRecipeIds.has(match.recipeId)).slice(0, 4) ?? [];
  const hasOnlyPlannedMatches = !!data?.discovery?.recommendations.length && !recommendations.length;

  return <SignedInShell activeSection="home">
    <div className="pantry-page space-y-8 pb-8">
      <header className="rounded-2xl border border-[#e5e1d8] bg-[#f4f1e8] px-5 py-6 sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6b7d6e]">Home</p>
          <h1 className="pantry-page-title mt-2">Your Kitchen</h1>
          {data?.discovery ? <p className="mt-2 text-base font-semibold text-[#526354] sm:text-lg">{data.discovery.pantryCount} pantry items · {data.discovery.recipeCount} recipes</p> : null}
          <nav aria-label="Quick kitchen actions" className="mt-6 flex flex-wrap gap-3">
            <Link className="pantry-button-primary" href="/recipes?import=1">Import recipe</Link>
            <Link className="pantry-button-secondary" href="/pantry/new">Add pantry ingredient</Link>
          </nav>
        </div>
      </header>

      {!data ? <p role="status" className="pantry-loading">Loading your kitchen...</p> : null}
      {data?.errors.length ? <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{data.errors.join(" ")}</p><button className="mt-2 font-bold underline" onClick={() => { invalidateClientCache(["/api/recipe-recommendations", "/api/recipes", "/api/pantry-items", "/api/weekly-plans", "/api/grocery-lists"]); setReload((value) => value + 1); }} type="button">Try again</button></div> : null}

      <section aria-labelledby="home-today-title">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#dce3d7] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#c5745a]">On your meal plan</p>
            <h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-today-title">What to cook today</h2>
          </div>
          <Link className="text-sm font-bold text-[#35644f] hover:underline" href="/meal-planner">Open meal plan →</Link>
        </div>
        {!data ? <p className="pantry-loading mt-4" role="status">Loading today’s meals...</p> :
          data.todayMeals === null ? <p className="mt-4 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">Today’s plan is unavailable. Try again or open your meal plan.</p> :
          data.todayMeals.length === 0 ? <div className="mt-4 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">Nothing planned for today. <Link className="font-bold text-[#35644f] underline" href="/meal-planner">Plan a meal</Link>{data.discovery?.recipeCount === 0 ? <> or <Link className="font-bold text-[#35644f] underline" href="/recipes?import=1">import a recipe</Link></> : null}.</div> :
          <ul className="mt-4 grid gap-4 lg:grid-cols-2">
            {data.todayMeals.map((meal) => {
              const recipe = recipeById.get(meal.recipeId);
              const rows = data.discovery?.ingredientAvailabilityByRecipe[meal.recipeId];
              return <li className="min-w-0" key={`${meal.recipeId}-${meal.mealSlot}-${meal.position}`}>
                {recipe ? <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipe.imageUrl} timeMinutes={recipe.timeMinutes} label={meal.mealSlot ? mealSlotLabel(meal.mealSlot) : "Unassigned"} availability={data.discovery ? (meal.cookedMealId ? null : availabilitySummary(rows)) : "Pantry availability unavailable"} actionsBelow actions={<CookedMealAction initialCookedMealId={meal.cookedMealId} onPantryChange={() => setReload((value) => value + 1)} plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }} recipeId={recipe.id} recipeName={recipe.name} />} /> :
                  <div className="rounded-2xl border border-[#e5e1d8] bg-white p-5"><p className="font-bold text-[#24342b]">Recipe unavailable</p><Link className="mt-2 inline-block text-sm font-bold text-[#35644f] underline" href="/meal-planner">Review meal plan</Link></div>}
              </li>;
            })}
          </ul>}
      </section>

      <section aria-labelledby="home-recipes-title">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#dce3d7] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#c5745a]">Ideas beyond today’s plan</p>
            <h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-recipes-title">Cook from your pantry</h2>
          </div>
          <Link className="text-sm font-bold text-[#35644f] hover:underline" href="/recipes">Browse recipes →</Link>
        </div>
        {data && !recommendations.length ? <div className="mt-4 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">{hasOnlyPlannedMatches ? "Your pantry matches are already on today’s plan." : data.discovery?.pantryCount === 0 ? <>Add ingredients to your <Link className="font-bold text-[#35644f] underline" href="/pantry">pantry</Link> to see recipe matches.</> : data.discovery?.recipeCount === 0 ? <>Add a <Link className="font-bold text-[#35644f] underline" href="/recipes">recipe</Link> to see what you can make.</> : "No matches yet. Try adding more pantry ingredients."}</div> : null}
        <ul className="mt-4 grid gap-4 lg:grid-cols-2">
          {recommendations.map((match) => {
            const recipe = recipeById.get(match.recipeId);
            return <li className="min-w-0" key={match.recipeId}>
              <RecipeCard id={match.recipeId} name={match.name} imageUrl={recipe?.imageUrl ?? null} timeMinutes={recipe?.timeMinutes ?? null} ingredientCount={match.total} availability={`${match.pantryCoveredNames.length}/${match.total} ingredients on hand`} />
            </li>;
          })}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="home-expiring-title" className="rounded-[1.75rem] border border-[#ecd8c8] bg-[#fff8f2] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#b46d53]">Pantry check</p><h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-expiring-title">Use soon</h2></div><Link className="text-sm font-bold text-[#35644f] hover:underline" href="/pantry">Open pantry →</Link></div>
          <p className="mt-2 text-sm text-[#6f7a71]">Items expiring in the next three days, plus overdue items.</p>
          {data && !expiring.length ? <p className="mt-4 text-sm text-[#526354]">Nothing expiring soon.</p> : null}
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">{expiring.map((item) => <li className="rounded-xl border border-[#f0dfd2] bg-white p-3" key={item.id}><p className="font-bold text-[#24342b]">{item.quantity ? `${[item.quantity, item.unit].filter(Boolean).join(" ")} ` : ""}{item.name}</p><p className={`mt-1 text-xs font-semibold ${item.expiresOn && item.expiresOn < todayKey ? "text-[#9b4f40]" : "text-[#946326]"}`}>{item.expiresOn && item.expiresOn < todayKey ? "Expired" : "Expires"} {item.expiresOn ? dateLabel(item.expiresOn) : ""}</p></li>)}</ul>
        </section>
        <section aria-labelledby="home-shop-title" className="rounded-[1.75rem] border border-[#d7e3d7] bg-[#edf4eb] p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6b7d6e]">Ready to shop</p>
          <h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-shop-title">Grocery list</h2>
          <p className="mt-3 text-sm text-[#526354]">{data?.groceryList ? `${data.groceryList.itemCount} items · ${data.groceryList.name}` : data?.errors.includes("Grocery lists could not load.") ? "List details unavailable" : "Build your next list"}</p>
          <Link className="pantry-button-primary mt-5" href="/grocery-list">Open grocery list →</Link>
        </section>
      </div>
    </div>
  </SignedInShell>;
}
