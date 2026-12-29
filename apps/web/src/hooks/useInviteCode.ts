"use client";

import { isFriendInviteLink, isFriendInvitePreview, readInviteToken, type FriendInviteLink } from "@pantry/shared/friends";
import { useCallback, useEffect, useState } from "react";

import { invalidateClientCache } from "@/lib/client-cache";
import { errorMessage, friendRequest, FriendRequestError } from "@/lib/friends-api";

const CHECK_MS = 4000;

/** An invite nobody has been sent, so opening the dialog again shows the same code instead of making another. */
let unsent: FriendInviteLink | null = null;
let request: Promise<FriendInviteLink> | null = null;

/** False once someone has used it. Someone else's code, from before signing in again, also counts as gone. */
async function isOpen({ url }: FriendInviteLink): Promise<boolean> {
  try {
    const { state } = await friendRequest("/api/friends/invites/preview", isFriendInvitePreview, { method: "POST", body: { token: readInviteToken(url) } });
    return state === "own";
  } catch (error) {
    if (error instanceof FriendRequestError && error.status === 410) {
      return false;
    }
    throw error;
  }
}

/** Callers at the same moment share one request, so they never make two invites. */
function getInvite(): Promise<FriendInviteLink> {
  request ??= (async () => {
    if (!unsent || !(await isOpen(unsent))) {
      unsent = await friendRequest("/api/friends/invites", isFriendInviteLink, { method: "POST" });
    }
    return unsent;
  })().finally(() => { request = null; });
  return request;
}

/** Your invite code while it is on screen. When someone uses it, the next one takes its place. */
export function useInviteCode() {
  const [invite, setInvite] = useState<FriendInviteLink | null>(null);
  const [wasUsed, setWasUsed] = useState(false);
  const [error, setError] = useState<{ message: string; needsName: boolean } | null>(null);

  const load = useCallback((isActive: () => boolean) => getInvite().then((next) => {
    if (isActive()) {
      setInvite(next);
      setError(null);
    }
  }, (caught: unknown) => {
    if (isActive()) {
      setInvite(null);
      setError({ message: errorMessage(caught), needsName: caught instanceof FriendRequestError && caught.code === "name_required" });
    }
  }), []);

  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!invite) {
      return;
    }
    let active = true;
    let checking = false;
    const timer = setInterval(async () => {
      if (checking || document.visibilityState !== "visible") {
        return;
      }
      checking = true;
      // A failed check changes nothing. The next one tries again.
      const open = await isOpen(invite).catch(() => true);
      checking = false;
      if (open || !active) {
        return;
      }
      clearInterval(timer);
      if (unsent === invite) {
        unsent = null;
      }
      invalidateClientCache(["/api/friends", "/api/home"]);
      setWasUsed(Date.now() < Date.parse(invite.expiresAt));
      void load(() => active);
    }, CHECK_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [invite, load]);

  /** Keeps a link that was sent to one person from being shown to the next. */
  const markSent = useCallback(() => { unsent = null; }, []);

  return { url: invite?.url ?? null, wasUsed, error, markSent };
}
