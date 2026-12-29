"use client";

import { isFriendsResponse, type FriendsResponse } from "@pantry/shared/friends";
import { useCallback, useEffect, useState } from "react";

import { invalidateClientCache, peekClientCache } from "@/lib/client-cache";
import { errorMessage, friendRequest } from "@/lib/friends-api";

/** Your friends, and whether they have shared anything new. */
export function useFriends() {
  const [data, setData] = useState<FriendsResponse | null>(() => peekClientCache("/api/friends", isFriendsResponse));
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    friendRequest("/api/friends", isFriendsResponse, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) {
        setData(result);
        setError(null);
      }
    }).catch((caught: unknown) => {
      if (!controller.signal.aborted) {
        setError(errorMessage(caught));
      }
    });
    return () => controller.abort();
  }, [requestNumber]);

  const reload = useCallback(() => {
    invalidateClientCache(["/api/friends"]);
    setRequestNumber((current) => current + 1);
  }, []);

  return { data, error, reload };
}
