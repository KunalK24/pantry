"use client";

import { isAcceptedInvite, isFriendInvitePreview, isInviteToken, type Friend, type FriendInvitePreview } from "@pantry/shared/friends";
import Link from "next/link";
import { useEffect, useState } from "react";

import AccessRequestButton from "@/components/AccessRequestButton";
import { Avatar } from "@/components/ProfileAvatar";
import { errorMessage, friendRequest, FriendRequestError } from "@/lib/friends-api";

import { DialogError } from "./FriendDialog";

const TOKEN_KEY = "pantry.friend-invite";

/** Reads the invite from the address. It is also kept for this tab, so it survives signing in. */
function readToken(): string | null {
  const fromAddress = window.location.hash.slice(1);
  try {
    if (isInviteToken(fromAddress)) {
      window.sessionStorage.setItem(TOKEN_KEY, fromAddress);
      return fromAddress;
    }
    const kept = window.sessionStorage.getItem(TOKEN_KEY);
    return isInviteToken(kept) ? kept : null;
  } catch {
    return isInviteToken(fromAddress) ? fromAddress : null;
  }
}

function forgetToken() {
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // It expires by itself, and works only once.
  }
}

const isIPhone = () => /iPhone|iPod/u.test(window.navigator.userAgent);
const title = "[font-family:Georgia,serif] text-3xl font-bold leading-tight tracking-[-0.03em] [overflow-wrap:anywhere]";
const body = "text-base leading-7 text-[#4e5c52] [overflow-wrap:anywhere]";

export default function AcceptInvite() {
  const [invite, setInvite] = useState<{ token: string; preview: FriendInvitePreview; appLink: string | null } | null>(null);
  const [friend, setFriend] = useState<Friend | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<{ message: string; needsName: boolean } | null>(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const token = readToken();
      if (!token) {
        throw new FriendRequestError("This invite link is incomplete. Ask your friend to send it again.", 0, null);
      }
      const preview = await friendRequest("/api/friends/invites/preview", isFriendInvitePreview, { method: "POST", body: { token }, signal: controller.signal });
      if (!controller.signal.aborted) {
        setInvite({ token, preview, appLink: isIPhone() ? `pantry://friends/invite?token=${token}` : null });
      }
    }
    load().catch((caught: unknown) => {
      if (!controller.signal.aborted) {
        if (caught instanceof FriendRequestError && caught.status === 410) {
          forgetToken();
        }
        setError(errorMessage(caught));
      }
    });
    return () => controller.abort();
  }, []);

  async function accept() {
    if (!invite || accepting) {
      return;
    }
    setAccepting(true);
    setAcceptError(null);
    try {
      const result = await friendRequest("/api/friends/invites/accept", isAcceptedInvite, { method: "POST", body: { token: invite.token } });
      forgetToken();
      setFriend(result.friend);
    } catch (caught) {
      setAcceptError({ message: errorMessage(caught), needsName: caught instanceof FriendRequestError && caught.code === "name_required" });
    } finally {
      setAccepting(false);
    }
  }

  if (error) {
    return <div className="space-y-4">
      <h1 className={title}>This invite didn’t open</h1>
      <p className={body} role="alert">{error}</p>
      <Link className="pantry-button-secondary" href="/">Go to Pantry</Link>
    </div>;
  }
  if (friend) {
    return <div className="space-y-4">
      <h1 className={title}>You and {friend.name} are friends</h1>
      <p className={body}>To share a recipe, open it and turn on “Share with friends”. {friend.name} can’t see any until you do.</p>
      <div className="flex flex-wrap gap-3">
        <Link className="pantry-button-primary" href="/recipes">Open my recipes</Link>
        <Link className="pantry-button-secondary" href={`/recipes?view=friends&friend=${friend.id}`}>See their recipes</Link>
      </div>
    </div>;
  }
  if (!invite) {
    return <p className="text-sm font-semibold text-[#69736b]" role="status">Opening your invite...</p>;
  }

  const { preview: { inviter, state }, appLink } = invite;
  const openInApp = appLink ? <a className="pantry-button-secondary" href={appLink}>Open in the Pantry app</a> : null;
  return (
    <div className="space-y-5">
      <Avatar className="size-20 text-4xl" initial={(Array.from(inviter.name)[0] ?? "").toUpperCase()} label="" path={inviter.photo} />
      <h1 className={title}>{state === "own" ? "This is your own invite" : state === "already-friends" ? `You’re already friends with ${inviter.name}` : `${inviter.name} wants to share recipes with you`}</h1>
      {state === "own" ? <>
        <p className={body}>Send this link to the person you want to add. It works once.</p>
        <Link className="pantry-button-primary" href="/account#friends">See your friends</Link>
      </> : state === "already-friends" ? <Link className="pantry-button-primary" href="/recipes?view=friends">See recipes from friends</Link> : <>
        <p className={body}>You’ll see the recipes {inviter.name} shares. {inviter.name} will see your name, your photo and only the recipes you share.</p>
        {state === "ready" ? <div className="flex flex-wrap gap-3">
          <button className="pantry-button-primary" disabled={accepting} onClick={() => void accept()} type="button">{accepting ? "Adding..." : `Add ${inviter.name}`}</button>
          <Link className="pantry-button-secondary" href="/">Not now</Link>
          {openInApp}
        </div> : <>
          <div className="flex flex-wrap gap-3">
            <Link className="pantry-button-primary" href="/sign-in?next=invite">Sign in to accept</Link>
            {openInApp}
          </div>
          <div className="border-t border-[#e5e1d8] pt-4 text-sm leading-6 text-[#5d6b61]">
            <p>New to Pantry? It’s invitation-only while we test it. Request access, then open this link again once you have an account.</p>
            <AccessRequestButton className="pantry-button-secondary mt-3" />
          </div>
        </>}
        <DialogError>{acceptError?.message ?? null}</DialogError>
        {acceptError?.needsName ? <Link className="pantry-button-primary" href="/account">Open Account</Link> : null}
      </>}
    </div>
  );
}
