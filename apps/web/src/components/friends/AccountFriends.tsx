"use client";

import type { FriendsResponse } from "@pantry/shared/friends";
import Link from "next/link";
import { useState } from "react";

import { FriendAvatar } from "@/components/ProfileAvatar";
import { useFriends } from "@/hooks/useFriends";
import { changeFriends, errorMessage } from "@/lib/friends-api";

import AddFriendDialog from "./AddFriendDialog";
import FriendDialog, { DialogError } from "./FriendDialog";
import ReportDialog from "./ReportDialog";

type FriendRow = FriendsResponse["friends"][number];

const row = "flex items-center justify-between gap-3 px-5 py-4 sm:px-6";
const detail = "mt-0.5 text-sm leading-6 text-[#5d6b61]";

/** The choices about one friend. `onEnded` runs after removing or blocking them. */
function ManageFriend({ friend, onClose, onEnded }: { friend: FriendRow; onClose: () => void; onEnded: () => void }) {
  const [step, setStep] = useState<"menu" | "remove" | "block" | "report">("menu");
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function endFriendship(kind: "remove" | "block") {
    setPending(true);
    setActionError(null);
    try {
      await (kind === "remove" ? changeFriends(`/api/friends/${friend.id}`, "DELETE") : changeFriends(`/api/friends/blocks/${friend.id}`, "POST"));
      onEnded();
    } catch (caught) {
      setActionError(errorMessage(caught));
      setPending(false);
    }
  }

  const menuButton = "flex w-full flex-col rounded-2xl border border-[#e5e1d8] bg-white px-4 py-3 text-left transition-colors hover:bg-[#f7f4ea] focus-visible:outline-2 focus-visible:outline-[#35644f]";
  return <>
    {step === "menu" ? <FriendDialog onClose={onClose} title={friend.name}>
      <div className="space-y-2">
        <button className={menuButton} onClick={() => setStep("remove")} type="button"><span className="font-bold">Remove friend</span><span className="text-sm text-[#5d6b61]">You stop seeing each other’s recipes. Saved copies stay.</span></button>
        <button className={menuButton} onClick={() => setStep("block")} type="button"><span className="font-bold text-[#a12f2f]">Block {friend.name}</span><span className="text-sm text-[#5d6b61]">Also stops new invites between you.</span></button>
        <button className={menuButton} onClick={() => setStep("report")} type="button"><span className="font-bold text-[#a12f2f]">Report {friend.name}</span><span className="text-sm text-[#5d6b61]">Tell us about a problem. They won’t know it was you.</span></button>
      </div>
    </FriendDialog> : null}
    {step === "remove" || step === "block" ? <FriendDialog busy={pending} closeLabel="Cancel" onClose={onClose} title={`${step === "remove" ? "Remove" : "Block"} ${friend.name}?`}>
      <p className="text-sm leading-6 text-[#4e5c52]">You’ll stop seeing each other’s recipes. Copies either of you saved will stay.{step === "block" ? " Neither of you will be able to add the other again unless you unblock them." : ""} {friend.name} won’t be told.</p>
      <DialogError>{actionError}</DialogError>
      <button className="pantry-button-destructive" disabled={pending} onClick={() => void endFriendship(step)} type="button">{pending ? "One moment..." : step === "remove" ? "Remove friend" : "Block"}</button>
    </FriendDialog> : null}
    {step === "report" ? <ReportDialog onClose={onClose} personName={friend.name} target={{ friendId: friend.id }} /> : null}
  </>;
}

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
    <details className="px-5 py-4 sm:px-6">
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

/** Who your friends are, and what they can see. Their recipes are in the recipe book. */
export default function AccountFriends({ headingClassName }: { headingClassName: string }) {
  const { data, error, reload } = useFriends();
  const [adding, setAdding] = useState(false);
  const [managed, setManaged] = useState<FriendRow | null>(null);

  return (
    <section aria-labelledby="friends" className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={headingClassName} id="friends">Friends</h2>
        <button className="pantry-button-primary" onClick={() => setAdding(true)} type="button">Add a friend</button>
      </div>
      <div className="mt-4 divide-y divide-[#e5e1d8] rounded-[1.75rem] border border-[#e5e1d8] bg-white">
        {!data ? <div className={row}>{error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error} <button className="font-bold underline" onClick={reload} type="button">Try again</button></p> : <p className="text-sm text-[#5d6b61]" role="status">Loading friends...</p>}</div> : null}
        {data?.friends.length === 0 ? <p className="px-5 py-4 text-base text-[#425347] sm:px-6">Add someone you know to swap recipes.</p> : null}
        {data?.friends.length ? <ul aria-label="Your friends" className="divide-y divide-[#e5e1d8]">
          {data.friends.map((friend) => (
            <li className={row} key={friend.id}>
              <Link className="group flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={`/recipes?view=friends&friend=${friend.id}`}>
                <FriendAvatar className="size-11 shrink-0 text-xl" friend={friend} />
                <span className="min-w-0">
                  <span className="block font-bold underline-offset-4 [overflow-wrap:anywhere] group-hover:underline">{friend.name}</span>
                  <span className={`block ${detail}`}>{friend.recipeCount === 0 ? "Nothing shared yet" : `${friend.recipeCount} ${friend.recipeCount === 1 ? "recipe" : "recipes"} shared`}</span>
                </span>
              </Link>
              <button aria-haspopup="dialog" aria-label={`Manage ${friend.name}`} className="pantry-button-secondary shrink-0" onClick={() => setManaged(friend)} type="button">Manage</button>
            </li>
          ))}
        </ul> : null}
        {data ? <div className={row}>
          <div>
            <h3 className="font-bold text-[#1c2c24]">Recipes you share</h3>
            <p className={detail}>{data.sharedCount === 0 ? "Friends can’t see any yet. Open a recipe to share it." : `Friends can see ${data.sharedCount} of your recipes.`}</p>
          </div>
          <Link className="pantry-button-secondary shrink-0" href={data.sharedCount === 0 ? "/recipes" : "/recipes?filter=shared"}>{data.sharedCount === 0 ? "My recipes" : "See them"}</Link>
        </div> : null}
        {data?.blocked.length ? <BlockedPeople onChange={reload} people={data.blocked} /> : null}
      </div>
      {adding ? <AddFriendDialog onClose={() => { setAdding(false); reload(); }} /> : null}
      {managed ? <ManageFriend friend={managed} onClose={() => setManaged(null)} onEnded={() => { setManaged(null); reload(); }} /> : null}
    </section>
  );
}
