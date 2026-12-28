import { isAccountResponse } from "@pantry/shared/account";
import { router, useSegments } from "expo-router";
import { useEffect, useRef } from "react";

import { getJson } from "@/api/client";
import { markAskedForProfile, wasAskedForProfile } from "@/auth/profile-prompt";
import { useAuth } from "@/auth/session";

/** Picks up profile changes made on another device, and asks an older account for its name once. */
export function useProfileCheck(token: string | null) {
  const { updateUser } = useAuth();
  const isOnTab = useSegments()[0] === "(tabs)";
  const isOnTabRef = useRef(isOnTab);
  useEffect(() => { isOnTabRef.current = isOnTab; }, [isOnTab]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    getJson("/api/auth/me", isAccountResponse, token, true).then(({ user }) => {
      if (!active) return;
      updateUser(user);
      // Never over the guide or anything else that is open: it asks at the next launch instead.
      if (user.name !== null || !isOnTabRef.current || wasAskedForProfile(user.id)) return;
      markAskedForProfile(user.id);
      router.push({ pathname: "/edit-profile", params: { finish: "1" } });
    }, () => undefined); // The saved profile stays, and the tab's own requests report any problem.
    return () => { active = false; };
  }, [token, updateUser]);
}
