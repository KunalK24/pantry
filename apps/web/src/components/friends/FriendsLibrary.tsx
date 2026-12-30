"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { EmptyShelf, ShelfHeader } from "@/components/Shelf";
import { useFriends } from "@/hooks/useFriends";

import AddFriendDialog from "./AddFriendDialog";
import FriendRecipeGrid from "./FriendRecipeGrid";
import FriendTile, { AddFriendTile, EveryoneTile } from "./FriendTile";

/** Everything friends share, or one friend's recipes. People are managed in Account. */
export default function FriendsLibrary({ friendId, sides }: { friendId: string | null; sides: ReactNode }) {
  const { data, error, reload } = useFriends();
  const [adding, setAdding] = useState(false);
  const friend = data?.friends.find(({ id }) => id === friendId);

  return (
    <div className="pantry-page">
      <ShelfHeader actions={data?.friends.length ? <Link className="pantry-button-primary" href="/account#friends">Manage friends</Link> : !data ? <span aria-hidden="true" className="pantry-button-primary invisible">Manage friends</span> : undefined} title="Recipe book" tone="recipes" />
      <div className="pantry-page-content space-y-6">
        {sides}
        {error && !data ? <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-800" role="alert">
          <p>{error}</p>
          <button className="mt-2 font-bold underline" onClick={reload} type="button">Try again</button>
        </div> : null}
        {!data && !error ? <p className="pantry-loading" role="status">Loading friends...</p> : null}
        {data?.friends.length === 0 ? (
          <EmptyShelf foods={["bowl", "bread", "basil"]} title="Cook from each other’s recipes">
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#6f7a71]">Add someone you know. You’ll each see only the recipes the other chooses to share.</p>
            <button className="pantry-button-primary mt-5" onClick={() => setAdding(true)} type="button">Add a friend</button>
          </EmptyShelf>
        ) : null}
        {data?.friends.length ? <>
          <ul aria-label="Show recipes from" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            <li><EveryoneTile isSelected={!friend} /></li>
            {data.friends.map((person) => <li key={person.id}><FriendTile friend={person} isSelected={person.id === friend?.id} /></li>)}
            <li><AddFriendTile onClick={() => setAdding(true)} /></li>
          </ul>
          {data.sharedCount === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] bg-[#cfdccb] px-5 py-4 sm:px-6">
              <p className="text-base text-[#34463a]">Your friends can’t see any of your recipes yet. Open one and turn on “Share with friends”.</p>
              <Link className="pantry-button-primary" href="/recipes">Open my recipes</Link>
            </div>
          ) : null}
          <FriendRecipeGrid empty={
            <EmptyShelf foods={["books", "jar"]} title="Nothing shared yet">
              <p className="mt-3 text-sm text-[#6f7a71]">Recipes {friend?.name ?? "your friends"} {friend ? "chooses" : "choose"} to share will show up here.</p>
            </EmptyShelf>
          } friendId={friend?.id} key={friend?.id ?? "everyone"} />
        </> : null}
      </div>
      {adding ? <AddFriendDialog onClose={() => { setAdding(false); reload(); }} /> : null}
    </div>
  );
}
