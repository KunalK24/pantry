"use client";

import { isRecipeSummaryPage, type RecipeSummaryPage } from "@pantry/shared/recipe";
import { bankRecipeListPath, countBankFilters, isBankFilters, noBankFilters, type BankFilters } from "@pantry/shared/recipe-bank";
import { useState, type ReactNode } from "react";

import LoadMore from "@/components/LoadMore";
import { EmptyShelf, ShelfHeader } from "@/components/Shelf";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagedList } from "@/hooks/usePagedList";
import { peekClientCache, rememberClientCache } from "@/lib/client-cache";

import BankFilterBar from "./BankFilterBar";
import BankRecipeCard from "./BankRecipeCard";

/** Where the filters are kept, so they are still on after opening a recipe. Signing out clears them. */
const FILTERS_KEY = "recipe-ideas/filters";

const recipesOf = (page: RecipeSummaryPage) => page.recipes;

/** Pantry's own recipes, with the ones this person has the most for first. */
export default function BankLibrary({ sides }: { sides: ReactNode }) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<BankFilters>(() => peekClientCache(FILTERS_KEY, isBankFilters) ?? noBankFilters);
  const query = useDebouncedValue(search).trim();
  const isFiltered = countBankFilters(filters) > 0;
  const list = usePagedList({
    path: bankRecipeListPath(query, filters),
    pageSize: 24, isPage: isRecipeSummaryPage, itemsOf: recipesOf, cachePrefix: "/api/recipe-bank",
  });

  function changeFilters(next: BankFilters) {
    setFilters(next);
    rememberClientCache(FILTERS_KEY, next);
  }

  return (
    <div className="pantry-page">
      <ShelfHeader title="Recipe book" tone="recipes" />
      <div className="pantry-page-content space-y-6">
        {sides}
        <p className="text-base text-[#425347]">Recipes for when you need an idea. The ones you have the most ingredients for come first.</p>
        {list.hasError ? <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-800" role="alert">
          <p>Unable to load recipe ideas.</p>
          <button className="mt-2 font-bold underline" onClick={list.reload} type="button">Try again</button>
        </div> : list.latest === null ? <p className="pantry-loading" role="status">Loading recipes...</p> : (
          <div className="space-y-5">
            <input aria-label="Search recipe ideas" className="h-12 w-full rounded-full border border-[#cfc9ba] bg-white px-5 text-sm font-semibold text-[#1c2c24] outline-none placeholder:text-[#69766c] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20 sm:max-w-md" maxLength={200} onChange={(event) => setSearch(event.target.value)} placeholder="Search recipe ideas" type="search" value={search} />
            <BankFilterBar filters={filters} onChange={changeFilters} />
            <p className="text-sm font-semibold text-[#5d6b61]" role="status">{list.latest.total} {list.latest.total === 1 ? "recipe" : "recipes"}</p>
            {list.items.length === 0 && !list.isRefreshing ? (
              <EmptyShelf foods={["jar"]} title="No recipes found."><p className="mt-3 text-sm text-[#6f7a71]">{isFiltered ? "Try turning off a filter." : "Try a recipe name or an ingredient."}</p></EmptyShelf>
            ) : (
              <ul aria-busy={list.isRefreshing} className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
                {list.items.map((recipe) => <li className="min-w-0" key={recipe.id}><BankRecipeCard recipe={recipe} /></li>)}
              </ul>
            )}
            {list.hasMore ? <LoadMore onLoadMore={list.loadMore} state={list.moreState} /> : null}
          </div>
        )}
      </div>
    </div>
  );
}
