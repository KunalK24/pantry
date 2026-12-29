"use client";

import { isFriendRecipePage, type FriendRecipePage } from "@pantry/shared/friends";
import { useEffect, useRef, useState, type ReactNode } from "react";

import LoadMore from "@/components/LoadMore";
import { EmptyShelf } from "@/components/Shelf";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagedList } from "@/hooks/usePagedList";
import { changeFriends } from "@/lib/friends-api";

import FriendRecipeCard from "./FriendRecipeCard";

const recipesOf = (page: FriendRecipePage) => page.recipes;

/** Friends' recipes with a search, from everyone or from one friend. */
export default function FriendRecipeGrid({ friendId, empty }: { friendId?: string; empty: ReactNode }) {
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search).trim();
  const path = `/api/friends/recipes?view=summary${friendId ? `&friendId=${encodeURIComponent(friendId)}` : ""}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
  const list = usePagedList({ path, pageSize: 24, isPage: isFriendRecipePage, itemsOf: recipesOf, cachePrefix: "/api/friends" });
  const isLoaded = list.latest !== null;
  const { isFetched } = list;
  const hasMarkedSeen = useRef(false);

  useEffect(() => {
    // Only the page with everyone's recipes counts as seeing them all, and only once they have loaded.
    if (isFetched && !friendId && !hasMarkedSeen.current) {
      hasMarkedSeen.current = true;
      changeFriends("/api/friends/seen", "POST").catch(() => undefined); // The dot stays until next time.
    }
  }, [friendId, isFetched]);

  if (list.hasError) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-800" role="alert">
      <p>Unable to load your friends’ recipes.</p>
      <button className="mt-2 font-bold underline" onClick={list.reload} type="button">Try again</button>
    </div>;
  }
  if (!isLoaded) {
    return <p className="pantry-loading" role="status">Loading recipes...</p>;
  }
  if (list.items.length === 0 && !query && !search && !list.isRefreshing) {
    return empty;
  }
  const searchLabel = friendId ? "Search their recipes" : "Search friends’ recipes";
  return (
    <div className="space-y-5">
      <input aria-label={searchLabel} className="h-12 w-full rounded-full border border-[#cfc9ba] bg-white px-5 text-sm font-semibold text-[#1c2c24] outline-none placeholder:text-[#69766c] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20 sm:max-w-md" maxLength={200} onChange={(event) => setSearch(event.target.value)} placeholder={searchLabel} type="search" value={search} />
      {list.items.length === 0 && !list.isRefreshing ? (
        <EmptyShelf foods={["jar"]} title="No recipes found."><p className="mt-3 text-sm text-[#6f7a71]">Try a recipe name or an ingredient.</p></EmptyShelf>
      ) : (
        <ul aria-busy={list.isRefreshing} className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          {list.items.map((recipe) => <li className="min-w-0" key={recipe.id}><FriendRecipeCard recipe={recipe} showNew showOwner={!friendId} /></li>)}
        </ul>
      )}
      {list.hasMore ? <LoadMore onLoadMore={list.loadMore} state={list.moreState} /> : null}
    </div>
  );
}
