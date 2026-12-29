import { isFriendInviteLink, isFriendInvitePreview, readInviteToken, type FriendInviteLink } from "@pantry/shared/friends";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";

import { ApiError, postJson } from "@/api/client";
import { useAuth } from "@/auth/session";

const CHECK_MS = 4000;

/** An invite nobody has been sent, so opening the screen again shows the same code instead of making another. */
let unsent: FriendInviteLink | null = null;

/** False once someone has used it. Someone else's code, from before signing in again, also counts as gone. */
async function isOpen({ url }: FriendInviteLink, token: string): Promise<boolean> {
  try {
    const { state } = await postJson("/api/friends/invites/preview", { token: readInviteToken(url) }, isFriendInvitePreview, token);
    return state === "own";
  } catch (error) {
    if (error instanceof ApiError && error.status === 410) return false;
    throw error;
  }
}

async function getInvite(token: string): Promise<FriendInviteLink> {
  if (!unsent || !(await isOpen(unsent, token))) {
    unsent = await postJson("/api/friends/invites", {}, isFriendInviteLink, token);
  }
  return unsent;
}

/** Your invite code while it is on screen. When someone uses it, the next one takes its place. */
export function useInviteCode(token: string) {
  const { clearSession } = useAuth();
  const [invite, setInvite] = useState<FriendInviteLink | null>(null);
  const [wasUsed, setWasUsed] = useState(false);
  const [error, setError] = useState<{ message: string; needsName: boolean } | null>(null);
  // Changing it loads again.
  const [attempt, setAttempt] = useState(0);

  // Coming back, such as after adding a name, loads again too.
  useFocusEffect(useCallback(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const next = await getInvite(token);
        if (!active) return;
        setInvite(next);
        setError(null);
        watch(next);
      } catch (caught) {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setInvite(null);
        setError({
          message: caught instanceof Error ? caught.message : "Unable to make a code. Try again.",
          needsName: caught instanceof ApiError && caught.status === 409,
        });
      }
    }

    function watch(current: FriendInviteLink) {
      timer = setTimeout(async () => {
        // A failed check changes nothing. The next one tries again.
        const open = AppState.currentState !== "active" || await isOpen(current, token).catch(() => true);
        if (!active) return;
        if (open) { watch(current); return; }
        if (unsent === current) unsent = null;
        setWasUsed(Date.now() < Date.parse(current.expiresAt));
        void load();
      }, CHECK_MS);
    }

    void load();
    return () => { active = false; clearTimeout(timer); };
    // Changing attempt loads again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, clearSession, token]));

  const retry = useCallback(() => { setError(null); setAttempt((value) => value + 1); }, []);
  /** Keeps a link that was sent to one person from being shown to the next. */
  const replaceSent = useCallback(() => { unsent = null; setInvite(null); setWasUsed(false); setAttempt((value) => value + 1); }, []);

  return { url: invite?.url ?? null, wasUsed, error, retry, replaceSent };
}
