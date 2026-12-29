"use client";

import type { FriendsResponse } from "@pantry/shared/friends";
import Link from "next/link";
import { useState } from "react";

import { FriendAvatar } from "@/components/ProfileAvatar";
import { EmptyShelf, ShelfHeader } from "@/components/Shelf";
import { useFriends } from "@/hooks/useFriends";
import { changeFriends, errorMessage } from "@/lib/friends-api";

import FriendRecipeGrid from "./FriendRecipeGrid";
import InviteFriendDialog from "./InviteFriendDialog";

function BlockedPeople({ people, onChange }: { people: FriendsResponse["blocked"]; onChange: () => void }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function unblock(id: string) {
    setPendingId(id);
    setError(null);
    try {
      await changeFriends(`/api/friends/blocks/${id}`, "DELETE");
      onChange();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <details className="rounded-[1.75rem] border border-[#e5e1d8] bg-white px-5 py-4 sm:px-6">
      <summary className="cursor-pointer font-bold">Blocked people ({people.length})</summary>
      <ul className="mt-3 divide-y divide-[#e5e1d8]">
        {people.map(({ id, name }) => (
          <li className="flex items-center justify-between gap-3 py-3" key={id}>
            <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
            <button aria-label={`Unblock ${name}`} className="pantry-button-secondary shrink-0" disabled={pendingId !== null} onClick={() => void unblock(id)} type="button">Unblock</button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-[#5d6b61]">Unblocking someone lets either of you send an invite again.</p>
      {error ? <p className="mt-2 text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
    </details>
  );
}

export default function FriendsPage() {
  const { data, error, reload } = useFriends();
  const [inviting, setInviting] = useState(false);
  const hasFriends = Boolean(data?.friends.length);

  function closeInvite() {
    setInviting(false);
    reload();
  }

  return (
    <div className="pantry-page">
      <ShelfHeader actions={hasFriends ? <>
        <button className="pantry-button-primary" onClick={() => setInviting(true)} type="button">Invite a friend</button>
        <Link className="pantry-button-secondary" href="/friends/share">Share recipes</Link>
      </> : undefined} title="Friends" tone="recipes" />
      <div className="pantry-page-content space-y-8">
        {error && !data ? <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-800" role="alert">
          <p>{error}</p>
          <button className="mt-2 font-bold underline" onClick={reload} type="button">Try again</button>
        </div> : null}
        {!data && !error ? <p className="pantry-loading" role="status">Loading friends...</p> : null}
        {data && !hasFriends ? (
          <EmptyShelf foods={["bowl", "bread", "basil"]} title="Cook from each other’s recipes">
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#6f7a71]">Invite someone you know. You’ll each see only the recipes the other chooses to share.</p>
            <button className="pantry-button-primary mt-5" onClick={() => setInviting(true)} type="button">Invite a friend</button>
          </EmptyShelf>
        ) : null}
        {data && hasFriends ? <>
          <ul aria-label="Your friends" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {data.friends.map((friend) => (
              <li key={friend.id}>
                <Link className="flex w-24 flex-col items-center gap-2 rounded-2xl p-2 text-center transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-[#35644f]" href={`/friends/${friend.id}`}>
                  <FriendAvatar className="size-16 text-3xl" friend={friend} />
                  <span className="line-clamp-2 text-sm font-bold leading-tight [overflow-wrap:anywhere]">{friend.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          {data.sharedCount === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] bg-[#cfdccb] px-5 py-4 sm:px-6">
              <p className="text-base text-[#34463a]">Your friends can’t see any of your recipes yet.</p>
              <Link className="pantry-button-primary" href="/friends/share">Pick a few to share</Link>
            </div>
          ) : null}
          <FriendRecipeGrid empty={
            <EmptyShelf foods={["books", "jar"]} title="Nothing shared yet">
              <p className="mt-3 text-sm text-[#6f7a71]">Recipes your friends choose to share will show up here.</p>
            </EmptyShelf>
          } />
        </> : null}
        {data?.blocked.length ? <BlockedPeople onChange={reload} people={data.blocked} /> : null}
      </div>
      {inviting ? <InviteFriendDialog onClose={closeInvite} /> : null}
    </div>
  );
}
