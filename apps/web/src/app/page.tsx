"use client";

import { clientFetch, invalidateClientCache, onReturn, peekClientCache } from "@/lib/client-cache";

import { shelfArt } from "@pantry/shared/food-art";
import { emptyIdeas, isHomeResponse, pantryIdeas, splitExpiring, todayPlan, type HomeResponse } from "@pantry/shared/home";
import type { PantryItem } from "@pantry/shared/pantry";
import { recipeImagePath } from "@pantry/shared/recipe";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import CookedMealAction from "@/components/CookedMealAction";
import BankRecipeCard from "@/components/recipe-bank/BankRecipeCard";
import FriendRecipeCard from "@/components/friends/FriendRecipeCard";
import HomeFriends from "@/components/friends/HomeFriends";
import HomePanel, { HomeCardShelf, homeSectionTitle as sectionTitle } from "@/components/HomePanel";
import RecipeCard from "@/components/RecipeCard";
import { Plank, ScaledFoodRow, ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";
import { mealSlotLabel } from "@/lib/meal-slots";
import { formatLocalDate } from "@/lib/week";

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
  const isReturning = useRef(false);

  // The pantry may have changed in another tab or on the phone.
  useEffect(() => onReturn(() => {
    isReturning.current = true;
    setReload((value) => value + 1);
  }), []);

  useEffect(() => {
    // Nobody asked for this refresh, so if it fails the page stays as it was.
    const isQuiet = isReturning.current;
    isReturning.current = false;
    const controller = new AbortController();
    clientFetch(path, { signal: controller.signal }).then(async (response) => {
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isHomeResponse(payload)) { throw new Error("Unable to load Home"); }
      if (controller.signal.aborted) { return; }
      setData(payload);
      setHasError(false);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted && !(error instanceof DOMException && error.name === "AbortError")) { setHasError((current) => current || !isQuiet || !peekClientCache(path, isHomeResponse)); }
    });
    return () => controller.abort();
  }, [path, reload]);

  const { expired, useSoon } = splitExpiring(data?.expiring ?? [], todayKey);
  const ideas = pantryIdeas({ recommendations: data?.recommendations ?? [], friendRecommendations: data?.friendRecommendations, bankRecommendations: data?.bankRecommendations });
  const today = data ? todayPlan(data) : [];
  const noIdeas = data && !ideas.own.length && !ideas.friends.length && !ideas.bank.length ? emptyIdeas(data) : null;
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

      {today.length ? <HomeCardShelf
        action={<Link className="pantry-button-secondary" href="/meal-planner">Open meal plan →</Link>}
        id="home-today-title"
        title="What to cook today"
        titleTarget="home"
        tone="today"
      >
        {today.map((meal) => {
          if (meal.simple) {
            const { id, name, ingredients, cookedMealId, availability } = meal.simple;
            return <RecipeCard key={id} id={name} href={null} name={name} imageUrl={null} timeMinutes={null} label={meal.mealSlot ? mealSlotLabel(meal.mealSlot) : "No meal type"} availability={cookedMealId || !availability.total ? null : `${availability.available}/${availability.total} on hand`} compact actionsBelow actions={<CookedMealAction fullWidth hasNothingToCheck={ingredients.length === 0} initialCookedMealId={cookedMealId} name={name} onPantryChange={() => setReload((value) => value + 1)} simpleMealId={id} />} />;
          }
          const { recipe } = meal;
          return recipe ? <RecipeCard key={meal.id} id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} label={meal.mealSlot ? mealSlotLabel(meal.mealSlot) : "No meal type"} availability={meal.cookedMealId ? null : recipe.availability.isReady ? "Ready to cook" : recipe.availability.total ? `${recipe.availability.available}/${recipe.availability.total} on hand` : null} isReady={recipe.availability.isReady} assumed={meal.cookedMealId ? undefined : recipe.availability.assumed} compact actionsBelow actions={<CookedMealAction fullWidth initialCookedMealId={meal.cookedMealId} onPantryChange={() => setReload((value) => value + 1)} plannedMeal={{ date: todayKey, mealSlot: meal.mealSlot, plannedServings: meal.plannedServings }} recipeId={recipe.id} name={recipe.name} />} /> :
            <div className="h-full rounded-[1.5rem] bg-(--recipe-card) p-5" key={meal.id}><p className="font-bold">Recipe unavailable</p><p className="mt-1 text-sm text-[#425347]">Open your meal plan to choose another.</p></div>;
        })}
      </HomeCardShelf> : <HomePanel
        actions={data?.recipeCount === 0 ? <Link className="pantry-button-primary" href="/recipes?import=1">Import a recipe →</Link> : <Link className="pantry-button-primary" href="/meal-planner">{data ? "Plan a meal →" : "Open meal plan →"}</Link>}
        foods={["bottle", "carrots", "bowl"]}
        id="home-today-title"
        title="What to cook today"
        titleTarget="home"
        tone="today"
      >{!data ? hasError ? "Today’s plan is unavailable. Try again or open your meal plan." : "Loading today’s meals..." : data.recipeCount === 0 ? "Nothing planned yet. Import a recipe, then plan when to cook it." : "Nothing planned yet. Pick something to cook."}</HomePanel>}

      {noIdeas ? <HomePanel
        actions={noIdeas.next === "pantry" ? <Link className="pantry-button-primary" href="/pantry/new">Add ingredients →</Link>
          : noIdeas.next === "bank" ? <Link className="pantry-button-primary" href="/recipes?view=ideas">See recipe ideas →</Link>
            : <Link className="pantry-button-primary" href="/recipes">Browse recipes →</Link>}
        foods={["pasta", "oil", "tomatoes"]}
        id="home-recipes-title"
        title="Cook from your pantry"
        tone="recipes"
      >{noIdeas.message}</HomePanel> : data ? <HomeCardShelf
        action={<Link className="pantry-button-secondary" href="/recipes">Browse recipes →</Link>}
        id="home-recipes-title"
        title="Cook from your pantry"
        tone="recipes"
      >
        {ideas.own.map(({ recipe, coveredCount, total }) => <RecipeCard key={recipe.id} id={recipe.id} name={recipe.name} imageUrl={recipeImagePath(recipe, "thumb")} timeMinutes={recipe.timeMinutes} compact availability={recipe.availability.isReady ? "Ready to cook" : `${coveredCount}/${total} on hand`} isReady={recipe.availability.isReady} assumed={recipe.availability.assumed} />)}
        {ideas.friends.map((recipe) => <FriendRecipeCard fromHome key={recipe.id} recipe={recipe} />)}
        {ideas.bank.map((recipe) => <BankRecipeCard fromHome key={recipe.id} recipe={recipe} />)}
      </HomeCardShelf> : null}

      {/* Two shelves share a row above the grocery list. A single one shares its row with the list, and with none the list has it all. */}
      <div className={`grid gap-3 sm:gap-5 ${hasBothShelves ? "grid-cols-2" : hasShelf ? "lg:grid-cols-2" : ""}`}>
      {useSoon.length ? <ExpiryShelf id="home-expiring-title" items={useSoon} paired={hasBothShelves} title="Use soon" tone="soon" todayKey={todayKey} /> : null}
      {expired.length ? <ExpiryShelf id="home-expired-title" items={expired} paired={hasBothShelves} title="Expired" tone="expired" todayKey={todayKey} /> : null}

      <HomePanel
        actions={<Link className="pantry-button-primary" href="/grocery-list">Open grocery list →</Link>}
        className={hasBothShelves ? "col-span-2" : ""}
        foods={hasBothShelves || !hasShelf ? ["greens", "bread", "milk", "apple"] : ["greens", "milk"]}
        id="home-shop-title"
        title="Grocery list"
        tone="groceries"
      >{data?.groceryList ? `${data.groceryList.toBuyCount ? `${data.groceryList.toBuyCount} to buy` : "Nothing left to buy"} · ${data.groceryList.name}` : hasError ? "List details unavailable" : "Build your next list"}</HomePanel>
      </div>

      {data ? <HomeFriends friends={data.friends} onAdded={() => { invalidateClientCache(["/api/home"]); setReload((value) => value + 1); }} /> : null}
      </div>
    </div>
  </SignedInShell>;
}
