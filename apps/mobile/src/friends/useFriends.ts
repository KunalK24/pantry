import { isFriendsResponse, type FriendsResponse } from "@pantry/shared/friends";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth } from "@/auth/session";

/** Your friends, refreshed each time the screen is shown. */
export function useFriends(token: string) {
  const { clearSession } = useAuth();
  const [data, setData] = useState<FriendsResponse | null>(() => peekJson("/api/friends", isFriendsResponse, token));
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force: boolean, isActive: () => boolean = () => true) => {
    try {
      const result = await getJson("/api/friends", isFriendsResponse, token, force);
      if (!isActive()) return;
      setData(result);
      setError(null);
    } catch (caught) {
      if (!isActive()) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to load your friends.");
    }
  }, [clearSession, token]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void load(false, () => active);
    return () => { active = false; };
  }, [load]));

  return { data, error, reload: () => load(true) };
}
