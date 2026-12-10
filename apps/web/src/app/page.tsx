"use client";

import { clearClientCache, clientFetch, peekClientCache } from "@/lib/client-cache";

import Link from "next/link";
import { useEffect, useState } from "react";

import RecipeThumbnail from "@/components/RecipeThumbnail";
import SignedInShell from "@/components/SignedInShell";
import { formatLocalDate, getLocalWeekStart } from "@/lib/week";

type Recommendation = { recipeId: string; name: string; pantryCoveredNames: string[]; missingNames: string[]; total: number };
type Recipe = { id: string; name: string; imageUrl: string | null; timeMinutes: number | null };
type PantryItem = { id: string; name: string; quantity: string | null; unit: string | null; expiresOn: string | null };
type GroceryList = { id: string; name: string; itemCount: number };
type HomeData = {
  discovery: { pantryCount: number; recipeCount: number; recommendations: Recommendation[] } | null;
  recipes: Recipe[];
  pantryItems: PantryItem[];
  plannedMeals: number | null;
  groceryList: GroceryList | null;
  errors: string[];
};

async function getJson(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await clientFetch(path, { cache: "no-store", signal });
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
  return {
    discovery: discoveryPayload ? {
      pantryCount: typeof discoveryPayload.pantryCount === "number" ? discoveryPayload.pantryCount : 0,
      recipeCount: typeof discoveryPayload.recipeCount === "number" ? discoveryPayload.recipeCount : 0,
      recommendations: list(discoveryPayload.recommendations).filter((item): item is Recommendation => {
        const value = record(item);
        return !!value && typeof value.recipeId === "string" && typeof value.name === "string" && Array.isArray(value.pantryCoveredNames) && Array.isArray(value.missingNames) && typeof value.total === "number";
      }),
    } : null,
    recipes: list(recipesPayload?.recipes).filter((item): item is Recipe => {
      const value = record(item);
      return !!value && typeof value.id === "string" && typeof value.name === "string" && (typeof value.imageUrl === "string" || value.imageUrl === null) && (typeof value.timeMinutes === "number" || value.timeMinutes === null);
    }),
    pantryItems: list(pantryPayload?.items).filter((item): item is PantryItem => {
      const value = record(item);
      return !!value && typeof value.id === "string" && typeof value.name === "string" && (typeof value.quantity === "string" || value.quantity === null) && (typeof value.unit === "string" || value.unit === null) && (typeof value.expiresOn === "string" || value.expiresOn === null);
    }),
    plannedMeals: planPayload ? list(plan?.meals).length : null,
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
          plannedMeals: results[3].status === "rejected" ? current.plannedMeals : next.plannedMeals,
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
  const recommendations = data?.discovery?.recommendations.slice(0, 4) ?? [];

  return <SignedInShell activeSection="home">
    <div className="mx-auto w-full max-w-[72rem] space-y-9">
      <header><h1 className="[font-family:Georgia,serif] text-[3rem] font-bold leading-tight text-[#24342b] sm:text-[3.6rem]">Your Kitchen</h1>{data?.discovery ? <p className="mt-2 text-base font-semibold text-[#526354] sm:text-lg">{data.discovery.pantryCount} pantry items · {data.discovery.recipeCount} recipes</p> : null}</header>
      {!data ? <p role="status" className="text-sm font-semibold text-[#69736b]">Loading your kitchen...</p> : null}
      {data?.errors.length ? <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{data.errors.join(" ")}</p><button className="mt-2 font-bold underline" onClick={() => { clearClientCache(); setData(null); setReload((value) => value + 1); }} type="button">Try again</button></div> : null}
      <section aria-labelledby="home-plan-title"><h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-plan-title">Plan & shop</h2><div className="mt-3 grid gap-4 sm:grid-cols-2"><Link className="rounded-2xl border border-[#e2e4da] bg-white p-5 shadow-sm transition-colors hover:border-[#8bb69a]" href="/meal-planner"><span className="text-xs font-bold uppercase tracking-[0.12em] text-[#6b7d6e]">This week</span><span className="mt-2 block [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]">Meal plan →</span><span className="mt-2 block text-sm text-[#526354]">{!data ? "Loading meals..." : data.plannedMeals === null ? "Meal count unavailable" : data.plannedMeals ? `${data.plannedMeals} ${data.plannedMeals === 1 ? "meal" : "meals"} planned` : "Pick a day to cook"}</span></Link><Link className="rounded-2xl border border-[#e2e4da] bg-white p-5 shadow-sm transition-colors hover:border-[#8bb69a]" href="/grocery-list"><span className="text-xs font-bold uppercase tracking-[0.12em] text-[#6b7d6e]">Ready to shop</span><span className="mt-2 block [font-family:Georgia,serif] text-2xl font-bold text-[#24342b]">Grocery list →</span><span className="mt-2 block text-sm text-[#526354]">{data?.groceryList ? `${data.groceryList.itemCount} items · ${data.groceryList.name}` : data?.errors.includes("Grocery lists could not load.") ? "List details unavailable" : "Build your next list"}</span></Link></div></section>
      <section aria-labelledby="home-recipes-title"><div className="flex items-center justify-between gap-3"><h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-recipes-title">Cook from your pantry</h2><Link className="text-sm font-bold text-[#35644f]" href="/recipes">See all →</Link></div>{data && !recommendations.length ? <div className="mt-3 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">{data.discovery?.pantryCount === 0 ? <>Add ingredients to your <Link className="font-bold text-[#35644f] underline" href="/pantry">pantry</Link> to see recipe matches.</> : data.discovery?.recipeCount === 0 ? <>Add a <Link className="font-bold text-[#35644f] underline" href="/recipes">recipe</Link> to see what you can make.</> : "No matches yet. Try adding more pantry ingredients."}</div> : null}<div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{recommendations.map((match) => { const recipe = recipeById.get(match.recipeId); return <Link className="overflow-hidden rounded-2xl border border-[#e2e4da] bg-white p-3 shadow-sm transition-colors hover:border-[#8bb69a]" href={`/recipes/${match.recipeId}`} key={match.recipeId}><RecipeThumbnail className="aspect-[4/3] w-full" id={match.recipeId} imageUrl={recipe?.imageUrl} name={match.name} /><span className="mt-3 block [font-family:Georgia,serif] text-lg font-bold text-[#24342b]">{match.name}</span><span className="mt-1 block text-xs font-bold text-[#35644f]">{match.pantryCoveredNames.length}/{match.total} ingredients on hand</span>{recipe?.timeMinutes ? <span className="mt-1 block text-xs text-[#6f7a71]">{recipe.timeMinutes} min</span> : null}{match.missingNames.length ? <span className="mt-2 block text-xs text-[#6f7a71]">Need {match.missingNames.slice(0, 2).join(", ")}{match.missingNames.length > 2 ? ` +${match.missingNames.length - 2}` : ""}</span> : <span className="mt-2 block text-xs text-[#35644f]">Ingredients on hand</span>}</Link>; })}</div></section>
      <section aria-labelledby="home-expiring-title"><div className="flex items-center justify-between gap-3"><h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="home-expiring-title">Use soon</h2><Link className="text-sm font-bold text-[#35644f]" href="/pantry">Open pantry →</Link></div><p className="mt-1 text-sm text-[#6f7a71]">Items expiring in the next three days, plus overdue items.</p>{data && !expiring.length ? <p className="mt-3 rounded-2xl border border-[#e2e4da] bg-white p-5 text-sm text-[#526354]">Nothing expiring soon.</p> : null}<ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{expiring.map((item) => <li className="rounded-xl border border-[#e2e4da] bg-white p-4" key={item.id}><p className="font-bold text-[#24342b]">{item.quantity ? `${[item.quantity, item.unit].filter(Boolean).join(" ")} ` : ""}{item.name}</p><p className={`mt-1 text-xs font-semibold ${item.expiresOn && item.expiresOn < todayKey ? "text-[#9b4f40]" : "text-[#946326]"}`}>{item.expiresOn && item.expiresOn < todayKey ? "Expired" : "Expires"} {item.expiresOn ? dateLabel(item.expiresOn) : ""}</p></li>)}</ul></section>
    </div>
  </SignedInShell>;
}
