"use client";

import { clientFetch, setClientCacheUser } from "@/lib/client-cache";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export default function SignOutButton() {
  const router = useRouter();
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSignOut() {
    if (submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await clientFetch("/api/auth/sign-out", { method: "POST" });
    } finally {
      setClientCacheUser(null);
      try {
        const { clearRecipeImportDraftMemory } = await import("@/components/ImportRecipeDialog");
        clearRecipeImportDraftMemory();
      } catch {
        // Navigation still completes if the import dialog module cannot load.
      }
      try {
        for (const key of Object.keys(window.sessionStorage)) {
          if (key.startsWith("pantry.recipe-import.draft.")) {
            window.sessionStorage.removeItem(key);
          }
        }
      } catch {
        // Sign-out still clears the in-memory cache when storage is unavailable.
      }
      submittingRef.current = false;
      setIsSubmitting(false);
      router.push("/sign-in");
      router.refresh();
    }
  }

  return (
    <button
      className="block rounded-lg px-3 py-2 text-sm font-bold text-[#66746a] transition-colors hover:bg-white/60 hover:text-[#285843] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-60"
      disabled={isSubmitting}
      onClick={handleSignOut}
      type="button"
    >
      {isSubmitting ? "Signing out..." : "Sign out"}
    </button>
  );
}
