"use client";

import Link from "next/link";
import { useRef, useState, type SubmitEvent } from "react";

import PasswordField from "@/components/PasswordField";
import { postAccountRequest } from "@/lib/account-request";

export default function ChangePasswordForm() {
  const submittingRef = useRef(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(setter: (value: string) => void, value: string) {
    setError(null);
    setIsSaved(false);
    setter(value);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    if (newPassword !== confirmation) {
      setError("The new passwords don't match.");
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    setIsSaved(false);
    const message = await postAccountRequest("/api/account/password", { currentPassword, newPassword });
    submittingRef.current = false;
    setIsSubmitting(false);
    if (message) {
      setError(message);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmation("");
    setIsSaved(true);
  }

  return (
    <form className="mt-4 max-w-md space-y-5" onSubmit={handleSubmit}>
      <fieldset className="space-y-5" disabled={isSubmitting}>
        <legend className="sr-only">Change password</legend>
        <PasswordField id="current-password" label="Current password" onChange={(value) => update(setCurrentPassword, value)} value={currentPassword} />
        <PasswordField hint="Use at least 8 characters." id="new-password" isNew label="New password" onChange={(value) => update(setNewPassword, value)} value={newPassword} />
        <PasswordField id="confirm-password" isNew label="Confirm new password" onChange={(value) => update(setConfirmation, value)} value={confirmation} />
      </fieldset>
      {error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
      {isSaved ? (
        <p className="text-sm font-semibold text-[#285843]" role="status">
          Password changed. Your other devices have been signed out.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <button className="pantry-button-primary" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Saving..." : "Change password"}
        </button>
        <Link className="text-sm font-bold text-[#35644f] max-sm:py-2 underline-offset-4 hover:underline" href="/forgot-password">
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}
