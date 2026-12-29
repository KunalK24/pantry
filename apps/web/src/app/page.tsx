"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import { shelfArt } from "@pantry/shared/food-art";
import { isHomeResponse, pantryIdeas, splitExpiring, type HomeResponse } from "@pantry/shared/home";
import type { PantryItem } from "@pantry/shared/pantry";
import { recipeImagePath } from "@pantry/shared/recipe";
import Link from "next/link";
import { useEffect, useState } from "react";

import CookedMealAction from "@/components/CookedMealAction";
import FriendRecipeCard from "@/components/friends/FriendRecipeCard";
import RecipeCard from "@/components/RecipeCard";
import { Plank, ScaledFoodRow, ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";
import { mealSlotLabel } from "@/lib/meal-slots";
import { formatLocalDate } from "@/lib/week";

const sectionTitle = "[font-family:Georgia,serif] text-[clamp(1.9rem,4vw,2.75rem)] font-bold leading-none tracking-[-0.03em] text-[#1c2c24]";

function dateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

const expiryTones = {
  soon: { wall: "bg-[#ebd5a3]", ledge: "bg-[#f4ead0]", text: "text-[#4b4327]", pill: "bg-[#ecc068] text-[#1c2c24]", button: "bg-[#ecc068]! text-[#1c2c24]! hover:bg-[#e2b253]!", hint: "Best used in the next three days." },
  expired: { wall: "bg-[#e8c3ad]", ledge: "bg-[#f6e4d9]", text: "text-[#5b3a2c]", pill: "bg-[#a04d38] text-white", button: "bg-[#a04d38]! text-white! hover:bg-[#8a402d]!", hint: "Past the date you set." },
};

/** Up to four pantry items on a shelf with their dates. `paired` shelves share a row on every screen. Leave the shelf out when it would be empty. */
function ExpiryShelf({ id, title, tone, items, todayKey, paired }: { id: string; title: string; tone: keyof typeof expiryTones; items: PantryItem[]; todayKey: string; paired: boolean }) {
  const shown = items.slice(0, 4);
  const colors = expiryTones[tone];

  return <section aria-labelledby={id} className={`flex min-w-0 flex-col overflow-hidden rounded-[2rem] ${colors.wall}`}>
    <div className="px-4 pt-5 sm:px-8 sm:pt-6">
      <h2 className={`${sectionTitle} ${paired ? "max-sm:text-2xl!" : ""}`} id={id}>{title}</h2>
      <p className={`mt-2 text-base ${paired ? "max-lg:hidden" : ""} ${colors.text}`}>{colors.hint}</p>
    </div>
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
    <ul className={`mt-3 flex flex-1 flex-wrap ${paired ? "max-lg:hidden" : ""}`}>{shown.map((item) => <li className="flex min-w-0 grow basis-1/2 flex-col text-center lg:basis-1/4" key={item.id}>
      <ScaledFoodRow className="h-16 justify-center px-3" foods={shelfArt([item.name], 1)} settle />
      <Plank slim />
      <div className={`flex-1 px-3 pb-3 pt-3 ${colors.ledge}`}>
        <p className="font-bold leading-snug [overflow-wrap:anywhere]">{item.name}</p>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          {item.quantity ? <p className={`text-sm ${colors.text}`}>{[item.quantity, item.unit].filter(Boolean).join(" ")}</p> : null}
          {item.expiresOn ? <p className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${colors.pill}`}>{item.expiresOn === todayKey ? "Today" : dateLabel(item.expiresOn)}</p> : null}
        </div>
      </div>
    </li>)}</ul>
    <div className={`px-3 pb-4 sm:px-8 sm:pb-6 ${colors.ledge}`}>
      <Link className={`pantry-button-primary max-sm:w-full max-sm:px-3! ${colors.button}`} href="/pantry">{items.length > 4 ? "See all" : "Open pantry"} →</Link>
    </div>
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
  const ideas = pantryIdeas({ recommendations: data?.recommendations ?? [], friendRecommendations: data?.friendRecommendations });
  const hasBothShelves = useSoon.length > 0 && expired.length > 0;
  const hasShelf = useSoon.length > 0 || expired.length > 0;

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={`${sectionTitle} w-fit rounded-lg`} data-first-use-target="home" id="home-today-title" tabIndex={-1}>What to cook today</h2>
          <Link className="pantry-button-secondary" href="/meal-planner">Open meal plan →</Link>
        </div>
        {!data ? !hasError ? <p className="pantry-loading mt-4" role="status">Loading today’s meals...</p> : <p className="mt-5 rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5 text-base text-[#425347]">Today’s plan is unavailable. Try again or open your meal plan.</p> :
          data.todayMeals.length === 0 ? <div className="mt-5 rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5 text-base text-[#425347]">{data.recipeCount === 0 ? "Nothing planned for today. Import a recipe, then plan when to cook it." : "Nothing planned for today."}</div> :
          <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),23rem))] gap-4 sm:gap-5">
            {data.todayMeals.map((meal) => {
              const { recipe } = meal;
              return <li className="min-w-0" key={meal.id}>
                {recipe ? <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} label={meal.mealSlot ? mealSlotLabel(meal.mealSlot) : "Unassigned"} availability={meal.cookedMealId ? null : recipe.availability.isReady ? "Ready to cook" : recipe.availability.total ? `${recipe.availability.available}/${recipe.availability.total} on hand` : null} isReady={recipe.availability.isReady} actionsBelow actions={<CookedMealAction fullWidth initialCookedMealId={meal.cookedMealId} onPantryChange={() => setReload((value) => value + 1)} plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }} recipeId={recipe.id} recipeName={recipe.name} />} /> :
                  <div className="rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5"><p className="font-bold text-[#24342b]">Recipe unavailable</p><p className="mt-1 text-sm text-[#425347]">Open your meal plan to choose another.</p></div>}
              </li>;
            })}
          </ul>}
      </section>

      <section aria-labelledby="home-recipes-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={sectionTitle} id="home-recipes-title">Cook from your pantry</h2>
          <Link className="pantry-button-secondary" href="/recipes">Browse recipes →</Link>
        </div>
        {data && !ideas.own.length && !ideas.friends.length ? <div className="mt-5 rounded-[1.5rem] border border-[#e5e1d8] bg-white p-5 text-base text-[#425347]">{data.hasOnlyPlannedMatches ? "Your pantry matches are already on today’s plan." : data.pantryCount === 0 ? "Add ingredients to your pantry to see recipe matches." : data.recipeCount === 0 ? "Add a recipe to see what you can make." : "You don’t have more than half the ingredients for any recipe yet. Try adding more to your pantry."}</div> : null}
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {ideas.own.map(({ recipe, coveredCount, total }) => <li className="min-w-0" key={recipe.id}>
            <RecipeCard id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} compact availability={recipe.availability.isReady ? "Ready to cook" : `${coveredCount}/${total} on hand`} isReady={recipe.availability.isReady} />
          </li>)}
          {ideas.friends.map((recipe) => <li className="min-w-0" key={recipe.id}><FriendRecipeCard recipe={recipe} /></li>)}
        </ul>
      </section>

      {/* Two shelves share a row above the grocery list. A single one shares its row with the list, and with none the list has it all. */}
      <div className={`grid gap-3 sm:gap-5 ${hasBothShelves ? "grid-cols-2" : hasShelf ? "lg:grid-cols-2" : ""}`}>
      {useSoon.length ? <ExpiryShelf id="home-expiring-title" items={useSoon} paired={hasBothShelves} title="Use soon" tone="soon" todayKey={todayKey} /> : null}
      {expired.length ? <ExpiryShelf id="home-expired-title" items={expired} paired={hasBothShelves} title="Expired" tone="expired" todayKey={todayKey} /> : null}

      <section aria-labelledby="home-shop-title" className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-[2rem] bg-[#cfdccb] ${hasBothShelves ? "col-span-2" : ""}`}>
        <div className="flex flex-1 items-end justify-between gap-6 px-5 sm:px-8">
          <div className="min-w-0 self-start py-5 sm:py-6">
            <h2 className={sectionTitle} id="home-shop-title">Grocery list</h2>
            <p className="mt-2 text-base text-[#34463a]">{data?.groceryList ? `${data.groceryList.toBuyCount ? `${data.groceryList.toBuyCount} to buy` : "Nothing left to buy"} · ${data.groceryList.name}` : hasError ? "List details unavailable" : "Build your next list"}</p>
            <Link className="pantry-button-primary mt-5" href="/grocery-list">Open grocery list →</Link>
          </div>
          <ScaledFoodRow className="h-24 shrink-0 gap-3 max-sm:hidden sm:h-32" foods={hasBothShelves || !hasShelf ? ["greens", "bread", "milk", "apple"] : ["greens", "milk"]} />
        </div>
        <Plank />
      </section>
      </div>
      </div>
    </div>
  </SignedInShell>;
}
