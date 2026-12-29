"use client";

import { isFriendInviteLink } from "@pantry/shared/friends";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { errorMessage, friendRequest, FriendRequestError } from "@/lib/friends-api";

import FriendDialog, { DialogError } from "./FriendDialog";

const SHARE_TEXT = "Let’s share recipes on Pantry. This link adds you as a friend:";

export default function InviteFriendDialog({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; needsName: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const requested = useRef(false);

  useEffect(() => {
    // Every link is a new invite, so a second run of this effect must not make another.
    if (requested.current) {
      return;
    }
    requested.current = true;
    friendRequest("/api/friends/invites", isFriendInviteLink, { method: "POST" })
      .then((link) => setUrl(link.url))
      .catch((caught: unknown) => setError({
        message: errorMessage(caught),
        needsName: caught instanceof FriendRequestError && caught.code === "name_required",
      }));
  }, []);

  async function copy() {
    if (!url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setError(null);
    } catch {
      setError({ message: "Your browser didn’t allow copying. Select the link and copy it instead.", needsName: false });
    }
  }

  async function share() {
    if (url) {
      // Closing the share sheet also rejects, and needs no message.
      await navigator.share({ text: SHARE_TEXT, url }).catch(() => undefined);
    }
  }

  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <FriendDialog onClose={onClose} title="Invite a friend">
      <p className="text-sm leading-6 text-[#4e5c52]">This link adds one person and expires in 7 days. You’ll each see only the recipes the other chooses to share.</p>
      {url ? <>
        <input aria-label="Invite link" className="h-12 w-full rounded-xl border border-[#d8d3c8] bg-[#f4f1e8] px-3 text-sm text-[#24342b]" onFocus={(event) => event.target.select()} readOnly value={url} />
        <div className="flex flex-wrap gap-3">
          {canShare ? <button className="pantry-button-primary" onClick={() => void share()} type="button">Send link</button> : null}
          <button className={canShare ? "pantry-button-secondary" : "pantry-button-primary"} onClick={() => void copy()} type="button">{copied ? "Copied" : "Copy link"}</button>
        </div>
        <p className="sr-only" role="status">{copied ? "Link copied" : ""}</p>
        <p className="text-sm leading-6 text-[#5d6b61]">If they don’t have a Pantry account yet, the link shows them how to ask for one.</p>
      </> : error ? null : <p className="text-sm font-semibold text-[#69736b]" role="status">Making a link...</p>}
      <DialogError>{error?.message ?? null}</DialogError>
      {error?.needsName ? <Link className="pantry-button-primary" href="/account">Open Account</Link> : null}
    </FriendDialog>
  );
}
