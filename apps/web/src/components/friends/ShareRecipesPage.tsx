"use client";

import { isSharedRecipesResponse } from "@pantry/shared/friends";
import { isRecipeSummaryPage, recipeImagePath, type RecipeSummary } from "@pantry/shared/recipe";
import Link from "next/link";
import { useEffect, useState } from "react";

import RecipeThumbnail from "@/components/RecipeThumbnail";
import { EmptyShelf, ShelfHeader } from "@/components/Shelf";
import { errorMessage, friendRequest } from "@/lib/friends-api";

import ShareSwitch from "./ShareSwitch";

/** Every recipe you own, with a switch for whether friends see it. */
export default function ShareRecipesPage() {
  const [recipes, setRecipes] = useState<RecipeSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const controller = new AbortController();
    friendRequest("/api/recipes?view=summary", isRecipeSummaryPage, { signal: controller.signal })
      .then((page) => { if (!controller.signal.aborted) { setRecipes(page.recipes); } })
      .catch((caught: unknown) => { if (!controller.signal.aborted) { setError(errorMessage(caught)); } });
    return () => controller.abort();
  }, []);

  const mark = (id: string, isShared: boolean) => setRecipes((current) => current?.map((recipe) => recipe.id === id ? { ...recipe, isShared } : recipe) ?? null);

  async function change(recipe: RecipeSummary, isShared: boolean) {
    setPendingIds((current) => new Set(current).add(recipe.id));
    setError(null);
    mark(recipe.id, isShared);
    try {
      await friendRequest("/api/friends/shared", isSharedRecipesResponse, { method: "PATCH", body: { recipeIds: [recipe.id], isShared } });
    } catch (caught) {
      mark(recipe.id, !isShared);
      setError(errorMessage(caught));
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(recipe.id);
        return next;
      });
    }
  }

  const term = search.trim().toLocaleLowerCase();
  const shown = recipes?.filter(({ name }) => name.toLocaleLowerCase().includes(term));
  const count = recipes?.filter(({ isShared }) => isShared).length ?? 0;
  return (
    <div className="pantry-page">
      <ShelfHeader actions={<Link className="pantry-button-primary" href="/friends">Done</Link>} title="Share recipes" tone="recipes" />
      <div className="pantry-page-content space-y-5">
        <p className="max-w-2xl text-base leading-7 text-[#425347]">Friends see only the recipes you turn on, and can save their own copy. Your pantry, plans and lists stay private.</p>
        {error ? <p className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-800" role="alert">{error}</p> : null}
        {!recipes && !error ? <p className="pantry-loading" role="status">Loading recipes...</p> : null}
        {recipes?.length === 0 ? <EmptyShelf foods={["books", "bowl", "basil"]} title="No recipes to share yet">
          <p className="mt-3 text-sm text-[#6f7a71]">Add a recipe to your book first.</p>
          <Link className="pantry-button-primary mt-5" href="/recipes">Open recipe book</Link>
        </EmptyShelf> : null}
        {recipes?.length ? <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <input aria-label="Search your recipes" className="h-12 min-w-0 flex-1 rounded-full border border-[#cfc9ba] bg-white px-5 text-sm font-semibold outline-none placeholder:text-[#69766c] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20 sm:max-w-md" onChange={(event) => setSearch(event.target.value)} placeholder="Search your recipes" type="search" value={search} />
            <p className="text-sm font-bold text-[#35644f]" role="status">{count} shown to friends</p>
          </div>
          <ul className="divide-y divide-[#e5e1d8] overflow-hidden rounded-[1.75rem] border border-[#e5e1d8] bg-white">
            {shown?.map((recipe) => (
              <li className="flex items-center gap-4 px-4 py-3 sm:px-5" key={recipe.id}>
                <RecipeThumbnail className="size-14" id={recipe.id} imageUrl={recipeImagePath(recipe, "thumb")} name={recipe.name} />
                <span className="min-w-0 flex-1 font-bold leading-snug [overflow-wrap:anywhere]">{recipe.name}</span>
                <ShareSwitch checked={recipe.isShared ?? false} disabled={pendingIds.has(recipe.id)} label={`Show ${recipe.name} to friends`} onChange={(isShared) => void change(recipe, isShared)} />
              </li>
            ))}
            {shown?.length === 0 ? <li className="px-5 py-6 text-sm text-[#69766c]">No recipes match that search.</li> : null}
          </ul>
        </> : null}
      </div>
    </div>
  );
}
