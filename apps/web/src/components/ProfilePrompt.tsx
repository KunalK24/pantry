"use client";

import { isAccountResponse, type AccountUser } from "@pantry/shared/account";
import { useEffect, useRef, useState } from "react";

import DialogHeader from "@/components/DialogHeader";
import ProfileForm from "@/components/ProfileForm";
import { clientFetch } from "@/lib/client-cache";
import { isGuideActive } from "@/lib/first-use-guide";

const ASKED_KEY_PREFIX = "pantry.profile-asked.";

// Every page has this, so it looks once per visit instead of on each one.
let hasChecked = false;

function claimPrompt(userId: string): boolean {
  try {
    const key = `${ASKED_KEY_PREFIX}${userId}`;
    if (window.localStorage.getItem(key)) {
      return false;
    }
    window.localStorage.setItem(key, "true");
    return true;
  } catch {
    // Without storage it would ask on every visit, so it doesn't ask at all.
    return false;
  }
}

/** Asks an account made before sign-up had a name to add one, once in each browser. */
export default function ProfilePrompt() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [user, setUser] = useState<AccountUser | null>(null);

  useEffect(() => {
    // The guide opens its own dialog, so this waits until it is finished.
    if (hasChecked || isGuideActive()) {
      return;
    }
    const controller = new AbortController();
    clientFetch("/api/auth/me", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      const payload: unknown = await response.json().catch(() => null);
      if (controller.signal.aborted || !response.ok || !isAccountResponse(payload)) {
        return;
      }
      hasChecked = true;
      if (payload.user.name === null && claimPrompt(payload.user.id)) {
        setUser(payload.user);
      }
    }).catch(() => {
      // The name can still be added from Account.
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (user) {
      dialogRef.current?.showModal();
    }
  }, [user]);

  if (!user) {
    return null;
  }

  const close = () => dialogRef.current?.close();
  return (
    <dialog aria-describedby="profile-prompt-description" aria-labelledby="profile-prompt-title" className="pantry-dialog pantry-dialog-compact" onClose={() => setUser(null)} ref={dialogRef}>
      <DialogHeader closeText="Not now" description="Pantry accounts now have a name, and a photo if you’d like one." descriptionId="profile-prompt-description" foods={[]} onClose={close} title="Finish your profile" titleId="profile-prompt-title" tone="account" />
      <div className="p-5 sm:p-7">
        <ProfileForm onDone={close} user={user} />
      </div>
    </dialog>
  );
}
