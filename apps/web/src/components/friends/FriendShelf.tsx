"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { FriendAvatar } from "@/components/ProfileAvatar";
import { EmptyShelf, Plank } from "@/components/Shelf";
import { useFriends } from "@/hooks/useFriends";
import { changeFriends, errorMessage } from "@/lib/friends-api";

import FriendDialog, { DialogError } from "./FriendDialog";
import FriendRecipeGrid from "./FriendRecipeGrid";
import ReportDialog from "./ReportDialog";

const backLink = "inline-flex rounded-lg py-2 text-sm font-bold text-[#35644f] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";

/** One friend's shared recipes, and the choices about that friend. */
export default function FriendShelf({ friendId }: { friendId: string }) {
  const router = useRouter();
  const { data, error, reload } = useFriends();
  const [open, setOpen] = useState<"menu" | "remove" | "block" | "report" | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const friend = data?.friends.find(({ id }) => id === friendId);

  async function endFriendship(kind: "remove" | "block") {
    setPending(true);
    setActionError(null);
    try {
      await (kind === "remove" ? changeFriends(`/api/friends/${friendId}`, "DELETE") : changeFriends(`/api/friends/blocks/${friendId}`, "POST"));
      router.replace("/friends");
    } catch (caught) {
      setActionError(errorMessage(caught));
      setPending(false);
    }
  }

  function show(next: typeof open) {
    setActionError(null);
    setOpen(next);
  }

  if (!friend) {
    return <div className="pantry-page pt-5">
      <Link className={backLink} href="/friends">← Back to Friends</Link>
      {error && !data ? <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-800" role="alert">{error} <button className="font-bold underline" onClick={reload} type="button">Try again</button></p>
        : data ? <p className="pantry-loading mt-4">This person isn’t in your friends list.</p>
          : <p className="pantry-loading mt-4" role="status">Loading...</p>}
    </div>;
  }

  const count = friend.recipeCount;
  const menuButton = "flex w-full flex-col rounded-2xl border border-[#e5e1d8] bg-white px-4 py-3 text-left transition-colors hover:bg-[#f7f4ea] focus-visible:outline-2 focus-visible:outline-[#35644f]";
  return (
    <div className="pantry-page space-y-6 pt-4">
      <Link className={backLink} href="/friends">← Back to Friends</Link>
      <header className="overflow-hidden rounded-[2rem] bg-[#cfdccb]">
        <div className="flex items-end gap-4 px-5 pt-6 sm:gap-6 sm:px-8">
          <FriendAvatar className="mb-4 size-20 border-4 border-[#fff4df] text-4xl sm:size-28 sm:text-5xl" friend={friend} />
          <div className="min-w-0 flex-1 pb-5">
            <h1 className="pantry-page-title [overflow-wrap:anywhere]">{friend.name}</h1>
            <p className="mt-2 text-base text-[#34463a]">{count === 0 ? "No recipes shared with you yet" : `${count} ${count === 1 ? "recipe" : "recipes"} shared with you`}</p>
          </div>
          <button aria-haspopup="dialog" className="pantry-button-secondary mb-5 shrink-0" onClick={() => show("menu")} type="button">Manage</button>
        </div>
        <Plank />
      </header>
      <FriendRecipeGrid empty={
        <EmptyShelf foods={["books", "jar"]} title="Nothing shared yet">
          <p className="mt-3 text-sm text-[#6f7a71]">Recipes {friend.name} chooses to share will show up here.</p>
        </EmptyShelf>
      } friendId={friendId} />

      {open === "menu" ? <FriendDialog onClose={() => show(null)} title={friend.name}>
        <div className="space-y-2">
          <button className={menuButton} onClick={() => show("remove")} type="button"><span className="font-bold">Remove friend</span><span className="text-sm text-[#5d6b61]">You stop seeing each other’s recipes. Saved copies stay.</span></button>
          <button className={menuButton} onClick={() => show("block")} type="button"><span className="font-bold text-[#a12f2f]">Block {friend.name}</span><span className="text-sm text-[#5d6b61]">Also stops new invites between you.</span></button>
          <button className={menuButton} onClick={() => show("report")} type="button"><span className="font-bold text-[#a12f2f]">Report {friend.name}</span><span className="text-sm text-[#5d6b61]">Tell us about a problem. They won’t know it was you.</span></button>
        </div>
      </FriendDialog> : null}
      {open === "remove" || open === "block" ? <FriendDialog busy={pending} closeLabel="Cancel" onClose={() => show(null)} title={`${open === "remove" ? "Remove" : "Block"} ${friend.name}?`}>
        <p className="text-sm leading-6 text-[#4e5c52]">You’ll stop seeing each other’s recipes. Copies either of you saved will stay.{open === "block" ? " Neither of you will be able to add the other again unless you unblock them." : ""} {friend.name} won’t be told.</p>
        <DialogError>{actionError}</DialogError>
        <button className="pantry-button-destructive" disabled={pending} onClick={() => void endFriendship(open)} type="button">{pending ? "One moment..." : open === "remove" ? "Remove friend" : "Block"}</button>
      </FriendDialog> : null}
      {open === "report" ? <ReportDialog onClose={() => show(null)} personName={friend.name} target={{ friendId }} /> : null}
    </div>
  );
}
