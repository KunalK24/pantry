"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import { isHomeResponse, type HomeResponse } from "@pantry/shared/home";
import { availabilityLabel, recipeImagePath } from "@pantry/shared/recipe";
import Link from "next/link";
import { useEffect, useState } from "react";

import CookedMealAction from "@/components/CookedMealAction";
import RecipeCard from "@/components/RecipeCard";
import SignedInShell from "@/components/SignedInShell";
import { mealSlotLabel } from "@/lib/meal-slots";
import { formatLocalDate } from "@/lib/week";

function dateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

export default function Home() {
  const todayKey = formatLocalDate(new Date());
  const path = `/api/home?date=${todayKey}`;
  const [data, setData] = useState<HomeResponse | null>(() => peekClientCache(path, isHomeResponse));
  const [hasError, setHasError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    clientFetch(path, { signal: controller.signal }).then(async (response) => {
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isHomeResponse(payload)) { throw new Error("Unable to load Home"); }
      if (controller.signal.aborted) { return; }
      setData(payload);
      setHasError(false);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted && !(error instanceof DOMException && error.name === "AbortError")) { setHasError(true); }
    });
    return () => controller.abort();
  }, [path, reload]);

  return <SignedInShell activeSection="home">
    <div className="pantry-page space-y-8 pb-8">
      <header className="rounded-2xl border border-[#e5e1d8] bg-[#f4f1e8] px-5 py-6 sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#6b7d6e]">Home</p>
          <h1 className="pantry-page-title mt-2">Your Kitchen</h1>
          {data ? <p className="mt-2 text-base font-semibold text-[#526354] sm:text-lg">{data.pantryCount} pantry items · {data.recipeCount} recipes</p> : null}
          <nav aria-label="Quick kitchen actions" className="mt-6 flex flex-wrap gap-3">
            <Link className="pantry-button-primary" href="/recipes?import=1">Import recipe</Link>
            <Link className="pantry-button-secondary" href="/pantry/new">Add pantry ingredient</Link>
          </nav>
        </div>
      </header>

      {!data && !hasError ? <p role="status" className="pantry-loading">Loading your kitchen...</p> : null}
      {hasError ? <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{data ? "Home could not be refreshed." : "Home could not load."}</p><button className="mt-2 font-bold underline" onClick={() => { invalidateClientCache(["/api/home"]); setReload((value) => value + 1); }} type="button">Try again</button></div> : null}

      <section aria-labelledby="home-today-title">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#dce3d7] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#c5745a]">On your meal plan</p>
            <h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-today-title">What to cook today</h2>
          </div>
          <Link className="text-sm font-bold text-[#35644f] hover:underline" href="/meal-planner">Open meal plan →</Link>
        </div>
        {!data ? !hasError ? <p className="pantry-loading mt-4" role="status">Loading today’s meals...</p> : <p className="mt-4 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">Today’s plan is unavailable. Try again or open your meal plan.</p> :
          data.todayMeals.length === 0 ? <div className="mt-4 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">Nothing planned for today. <Link className="font-bold text-[#35644f] underline" href="/meal-planner">Plan a meal</Link>{data.recipeCount === 0 ? <> or <Link className="font-bold text-[#35644f] underline" href="/recipes?import=1">import a recipe</Link></> : null}.</div> :
          <ul className="mt-4 grid gap-4 lg:grid-cols-2">
            {data.todayMeals.map((meal) => {
              const { recipe } = meal;
              return <li className="min-w-0" key={meal.id}>
                {recipe ? <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} label={meal.mealSlot ? mealSlotLabel(meal.mealSlot) : "Unassigned"} availability={meal.cookedMealId ? null : availabilityLabel(recipe.availability)} actionsBelow actions={<CookedMealAction initialCookedMealId={meal.cookedMealId} onPantryChange={() => setReload((value) => value + 1)} plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }} recipeId={recipe.id} recipeName={recipe.name} />} /> :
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
        {data && !data.recommendations.length ? <div className="mt-4 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">{data.hasOnlyPlannedMatches ? "Your pantry matches are already on today’s plan." : data.pantryCount === 0 ? <>Add ingredients to your <Link className="font-bold text-[#35644f] underline" href="/pantry">pantry</Link> to see recipe matches.</> : data.recipeCount === 0 ? <>Add a <Link className="font-bold text-[#35644f] underline" href="/recipes">recipe</Link> to see what you can make.</> : "No matches yet. Try adding more pantry ingredients."}</div> : null}
        <ul className="mt-4 grid gap-4 lg:grid-cols-2">
          {data?.recommendations.map(({ recipe, coveredCount, total }) => <li className="min-w-0" key={recipe.id}>
            <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} ingredientCount={total} availability={`${coveredCount}/${total} ingredients on hand`} />
          </li>)}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="home-expiring-title" className="rounded-[1.75rem] border border-[#ecd8c8] bg-[#fff8f2] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#b46d53]">Pantry check</p><h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-expiring-title">Use soon</h2></div><Link className="text-sm font-bold text-[#35644f] hover:underline" href="/pantry">Open pantry →</Link></div>
          <p className="mt-2 text-sm text-[#6f7a71]">Items expiring in the next three days, plus overdue items.</p>
          {data && !data.expiring.length ? <p className="mt-4 text-sm text-[#526354]">Nothing expiring soon.</p> : null}
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">{data?.expiring.map((item) => <li className="rounded-xl border border-[#f0dfd2] bg-white p-3" key={item.id}><p className="font-bold text-[#24342b]">{item.quantity ? `${[item.quantity, item.unit].filter(Boolean).join(" ")} ` : ""}{item.name}</p><p className={`mt-1 text-xs font-semibold ${item.expiresOn && item.expiresOn < todayKey ? "text-[#9b4f40]" : "text-[#946326]"}`}>{item.expiresOn && item.expiresOn < todayKey ? "Expired" : "Expires"} {item.expiresOn ? dateLabel(item.expiresOn) : ""}</p></li>)}</ul>
        </section>
        <section aria-labelledby="home-shop-title" className="rounded-[1.75rem] border border-[#d7e3d7] bg-[#edf4eb] p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#6b7d6e]">Ready to shop</p>
          <h2 className="mt-1 [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-shop-title">Grocery list</h2>
          <p className="mt-3 text-sm text-[#526354]">{data?.groceryList ? `${data.groceryList.itemCount} items · ${data.groceryList.name}` : hasError ? "List details unavailable" : "Build your next list"}</p>
          <Link className="pantry-button-primary mt-5" href="/grocery-list">Open grocery list →</Link>
        </section>
      </div>
    </div>
  </SignedInShell>;
}
