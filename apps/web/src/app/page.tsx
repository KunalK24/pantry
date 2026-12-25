"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import { shelfArt } from "@pantry/shared/food-art";
import { isHomeResponse, splitExpiring, type HomeResponse } from "@pantry/shared/home";
import type { PantryItem } from "@pantry/shared/pantry";
import { recipeImagePath } from "@pantry/shared/recipe";
import Link from "next/link";
import { useEffect, useState } from "react";

import CookedMealAction from "@/components/CookedMealAction";
import RecipeCard from "@/components/RecipeCard";
import { Plank, ScaledFoodRow, ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";
import { mealSlotLabel } from "@/lib/meal-slots";
import { formatLocalDate } from "@/lib/week";

const sectionTitle = "[font-family:Georgia,serif] text-[clamp(1.9rem,4vw,2.75rem)] font-bold leading-none tracking-[-0.03em] text-[#1c2c24]";
const sectionLink = "rounded-lg py-1 max-sm:-my-2 max-sm:py-3 text-sm font-bold text-[#1d4435] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4435]";

function dateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

const expiryTones = {
  soon: { wall: "bg-[#ebd5a3]", ledge: "bg-[#f4ead0]", text: "text-[#4b4327]", pill: "bg-[#ecc068] text-[#1c2c24]", hint: "Best used in the next three days." },
  expired: { wall: "bg-[#e8c3ad]", ledge: "bg-[#f6e4d9]", text: "text-[#5b3a2c]", pill: "bg-[#a04d38] text-white", hint: "Past the date you set." },
};

/** Up to four pantry items on a shelf with their dates. `paired` shelves share a row on every screen. `items` is null until Home loads. */
function ExpiryShelf({ id, title, tone, items, todayKey, paired }: { id: string; title: string; tone: keyof typeof expiryTones; items: PantryItem[] | null; todayKey: string; paired: boolean }) {
  const shown = items?.slice(0, 4) ?? [];
  const colors = expiryTones[tone];

  return <section aria-labelledby={id} className={`flex min-w-0 flex-col overflow-hidden rounded-[2rem] ${colors.wall}`}>
    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1 px-4 pt-6 sm:px-8 sm:pt-8">
      <div>
        <h2 className={`${sectionTitle} ${paired ? "max-sm:text-2xl!" : ""}`} id={id}>{title}</h2>
        <p className={`mt-2 text-base ${paired ? "max-lg:hidden" : ""} ${colors.text}`}>{colors.hint}</p>
      </div>
      <Link className={sectionLink} href="/pantry">{items && items.length > 4 ? "See all" : "Open pantry"} →</Link>
    </div>
    {items && !items.length ? <p className="px-5 pb-8 pt-5 text-base font-semibold sm:px-8">Nothing expiring soon.</p> : null}
    {/* Half of a small screen is too narrow for a column per item, so the foods share the shelf above a list. */}
    {paired ? <div className="mt-4 flex flex-1 flex-col lg:hidden">
      <ScaledFoodRow className="h-14 justify-center gap-2 px-3" foods={shelfArt(shown.map(({ name }) => name), 3)} settle />
      <Plank slim />
      <ul className={`flex-1 space-y-2.5 px-3 pb-4 pt-3 sm:px-8 ${colors.ledge}`}>{shown.map((item) => <li className="flex items-center justify-between gap-2 max-[22.5rem]:flex-wrap max-[22.5rem]:gap-y-0.5" key={item.id}>
        <span className="min-w-0 text-sm font-bold leading-snug [overflow-wrap:anywhere]">{item.name}</span>
        {item.expiresOn ? <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${colors.pill}`}>{item.expiresOn === todayKey ? "Today" : dateLabel(item.expiresOn)}</span> : null}
      </li>)}</ul>
    </div> : null}
    {/* Each item brings its own length of shelf and grows to fill its row, so the shelf never stops short. */}
    <ul className={`mt-6 flex flex-1 flex-wrap ${paired ? "max-lg:hidden" : ""}`}>{shown.map((item) => <li className="flex min-w-0 grow basis-1/2 flex-col text-center lg:basis-1/4" key={item.id}>
      <ScaledFoodRow className="h-20 justify-center px-3" foods={shelfArt([item.name], 1)} settle />
      <Plank slim />
      <div className={`flex-1 px-3 pb-5 pt-3 ${colors.ledge}`}>
        <p className="font-bold leading-snug [overflow-wrap:anywhere]">{item.name}</p>
        {item.quantity ? <p className={`text-sm ${colors.text}`}>{[item.quantity, item.unit].filter(Boolean).join(" ")}</p> : null}
        {item.expiresOn ? <p className={`mt-1.5 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${colors.pill}`}>
          {item.expiresOn === todayKey ? "Today" : dateLabel(item.expiresOn)}
        </p> : null}
      </div>
    </li>)}</ul>
  </section>;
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

  const { expired, useSoon } = splitExpiring(data?.expiring ?? [], todayKey);

  return <SignedInShell activeSection="home">
    <div className="pantry-page">
      <ShelfHeader
        actions={<>
          <Link className="pantry-button-primary" href="/recipes?import=1">Import recipe</Link>
          <Link className="pantry-button-secondary" href="/pantry/new">Add pantry ingredient</Link>
        </>}
        title="Your Kitchen"
        tone="home"
      >
        <p className="mt-4 min-h-7 text-lg text-[#dbe8da] max-sm:whitespace-nowrap max-sm:text-base">{data ? `${data.pantryCount} pantry items · ${data.recipeCount} recipes` : null}</p>
      </ShelfHeader>

      <div className="space-y-14 pt-10 sm:pt-12">
      {!data && !hasError ? <p role="status" className="pantry-loading">Loading your kitchen...</p> : null}
      {hasError ? <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{data ? "Home could not be refreshed." : "Home could not load."}</p><button className="mt-2 font-bold underline" onClick={() => { invalidateClientCache(["/api/home"]); setReload((value) => value + 1); }} type="button">Try again</button></div> : null}

      <section aria-labelledby="home-today-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className={`${sectionTitle} w-fit rounded-lg`} data-first-use-target="home" id="home-today-title" tabIndex={-1}>What to cook today</h2>
          <Link className={sectionLink} href="/meal-planner">Open meal plan →</Link>
        </div>
        {!data ? !hasError ? <p className="pantry-loading mt-4" role="status">Loading today’s meals...</p> : <p className="mt-5 rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5 text-base text-[#425347]">Today’s plan is unavailable. Try again or open your meal plan.</p> :
          data.todayMeals.length === 0 ? <div className="mt-5 rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5 text-base text-[#425347]">Nothing planned for today. <Link className="font-bold text-[#35644f] underline" href="/meal-planner">Plan a meal</Link>{data.recipeCount === 0 ? <> or <Link className="font-bold text-[#35644f] underline" href="/recipes?import=1">import a recipe</Link></> : null}.</div> :
          <ul className="mt-5 grid gap-4 sm:gap-5 lg:grid-cols-2">
            {data.todayMeals.map((meal) => {
              const { recipe } = meal;
              return <li className="min-w-0" key={meal.id}>
                {recipe ? <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} label={meal.mealSlot ? mealSlotLabel(meal.mealSlot) : "Unassigned"} availability={meal.cookedMealId ? null : recipe.availability.isReady ? "Ready to cook" : recipe.availability.total ? `${recipe.availability.available}/${recipe.availability.total} on hand` : null} isReady={recipe.availability.isReady} actionsBelow actions={<CookedMealAction initialCookedMealId={meal.cookedMealId} onPantryChange={() => setReload((value) => value + 1)} plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }} recipeId={recipe.id} recipeName={recipe.name} />} /> :
                  <div className="rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5"><p className="font-bold text-[#24342b]">Recipe unavailable</p><Link className="mt-2 inline-block text-sm font-bold text-[#35644f] underline" href="/meal-planner">Review meal plan</Link></div>}
              </li>;
            })}
          </ul>}
      </section>

      <section aria-labelledby="home-recipes-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className={sectionTitle} id="home-recipes-title">Cook from your pantry</h2>
          <Link className={sectionLink} href="/recipes">Browse recipes →</Link>
        </div>
        {data && !data.recommendations.length ? <div className="mt-5 rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5 text-base text-[#425347]">{data.hasOnlyPlannedMatches ? "Your pantry matches are already on today’s plan." : data.pantryCount === 0 ? <>Add ingredients to your <Link className="font-bold text-[#35644f] underline" href="/pantry">pantry</Link> to see recipe matches.</> : data.recipeCount === 0 ? <>Add a <Link className="font-bold text-[#35644f] underline" href="/recipes">recipe</Link> to see what you can make.</> : "You don’t have more than half the ingredients for any recipe yet. Try adding more to your pantry."}</div> : null}
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {data?.recommendations.map(({ recipe, coveredCount, total }) => <li className="min-w-0" key={recipe.id}>
            <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} compact availability={recipe.availability.isReady ? "Ready to cook" : `${coveredCount}/${total} on hand`} isReady={recipe.availability.isReady} />
          </li>)}
        </ul>
      </section>

      {/* Use soon always shares its row: with expired food when there is some, otherwise with the grocery list. */}
      <div className={`grid gap-3 sm:gap-5 ${expired.length ? "grid-cols-2" : "lg:grid-cols-2"}`}>
      <ExpiryShelf id="home-expiring-title" items={data ? useSoon : null} paired={expired.length > 0} title="Use soon" tone="soon" todayKey={todayKey} />
      {expired.length ? <ExpiryShelf id="home-expired-title" items={expired} paired title="Expired" tone="expired" todayKey={todayKey} /> : null}

      <section aria-labelledby="home-shop-title" className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-[2rem] bg-[#cfdccb] ${expired.length ? "col-span-2" : ""}`}>
        <div className="flex flex-1 items-end justify-between gap-6 px-5 sm:px-8">
          <div className="min-w-0 self-start py-7 sm:py-8">
            <h2 className={sectionTitle} id="home-shop-title">Grocery list</h2>
            <p className="mt-2 text-base text-[#34463a]">{data?.groceryList ? `${data.groceryList.toBuyCount ? `${data.groceryList.toBuyCount} to buy` : "Nothing left to buy"} · ${data.groceryList.name}` : hasError ? "List details unavailable" : "Build your next list"}</p>
            <Link className="pantry-button-primary mt-5" href="/grocery-list">Open grocery list →</Link>
          </div>
          <ScaledFoodRow className="h-24 shrink-0 gap-3 max-sm:hidden sm:h-32" foods={expired.length ? ["greens", "bread", "milk", "apple"] : ["greens", "milk"]} />
        </div>
        <Plank />
      </section>
      </div>
      </div>
    </div>
  </SignedInShell>;
}
