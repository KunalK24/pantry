"use client";

import { clearSessionData } from "@/lib/clear-session-data";
import { clientFetch } from "@/lib/client-cache";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const variantClasses = {
  // A quiet text link, for navigation bars.
  link: "block rounded-lg px-3 py-2 text-sm font-bold text-[#66746a] transition-colors hover:bg-white/60 hover:text-[#285843]",
  // A bordered button, for the Account page.
  button: "rounded-xl border border-[#d9c2b9] bg-white px-4 py-2.5 text-sm font-bold text-[#9b4f40] transition-colors hover:bg-[#f6e8e2]",
};

export default function SignOutButton({ variant = "link" }: { variant?: keyof typeof variantClasses }) {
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
      await clearSessionData();
      submittingRef.current = false;
      setIsSubmitting(false);
      router.push("/sign-in");
      router.refresh();
    }
  }

  return (
    <button
      className={`${variantClasses[variant]} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-60`}
      disabled={isSubmitting}
      onClick={handleSignOut}
      type="button"
    >
      {isSubmitting ? "Signing out..." : "Sign out"}
    </button>
  );
}
