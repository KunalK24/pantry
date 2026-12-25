"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type SubmitEvent } from "react";

import PasswordField from "@/components/PasswordField";
import { postAccountRequest } from "@/lib/account-request";
import { clearSessionData } from "@/lib/clear-session-data";

const linkClasses = "inline-block text-sm font-bold text-[#35644f] underline-offset-4 hover:underline";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function ResetPasswordForm() {
  // The emailed token stays in the URL fragment, which browsers never send to a server.
  const token = useSyncExternalStore(subscribeToHash, () => window.location.hash.slice(1), () => null);
  const submittingRef = useRef(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    if (password !== confirmation) {
      setError("The passwords don't match.");
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    const message = await postAccountRequest("/api/auth/password-reset/confirm", { token, password });
    if (message) {
      setError(message);
    } else {
      await clearSessionData();
      setIsDone(true);
    }
    submittingRef.current = false;
    setIsSubmitting(false);
  }

  if (token === null) {
    return <p className="text-sm text-[#6f7a71]" role="status">Opening your reset link...</p>;
  }

  return (
    <div className="space-y-6">
      <h1 className="[font-family:Georgia,serif] text-4xl font-bold leading-none tracking-[-0.03em]">Choose a new password</h1>
      {isDone ? (
        <>
          <p className="text-sm leading-6 text-[#4e5c52]" role="status">
            Your password has been changed and every device has been signed out.
          </p>
          <Link className="pantry-button-primary" href="/sign-in">Sign in</Link>
        </>
      ) : !token ? (
        <p className="text-sm leading-6 text-[#4e5c52]">
          This reset link is incomplete. Open the full link from your email, or ask for a new one.
        </p>
      ) : (
        <form className="space-y-6" onSubmit={handleSubmit}>
          <fieldset className="space-y-6" disabled={isSubmitting}>
            <legend className="sr-only">New password</legend>
            <PasswordField hint="Use at least 8 characters." id="reset-password" isNew label="New password" onChange={setPassword} value={password} />
            <PasswordField id="reset-password-confirm" isNew label="Confirm new password" onChange={setConfirmation} value={confirmation} />
          </fieldset>
          {error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
          <button className="pantry-button-primary" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Saving..." : "Change password"}
          </button>
        </form>
      )}
      {isDone ? null : <Link className={linkClasses} href="/forgot-password">Request a new link</Link>}
    </div>
  );
}
