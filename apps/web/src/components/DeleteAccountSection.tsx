"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";

import PasswordField from "@/components/PasswordField";
import { postAccountRequest } from "@/lib/account-request";
import { clearSessionData } from "@/lib/clear-session-data";

export default function DeleteAccountSection() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const submittingRef = useRef(false);
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openDialog() {
    setPassword("");
    setError(null);
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (!submittingRef.current) {
      dialogRef.current?.close();
    }
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    const message = await postAccountRequest("/api/account/delete", { password });
    if (message) {
      setError(message);
      submittingRef.current = false;
      setIsSubmitting(false);
      return;
    }
    await clearSessionData();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <>
      <button className="pantry-button-secondary mt-4 text-[#a74336]!" onClick={openDialog} ref={triggerRef} type="button">
        Delete account
      </button>
      <dialog
        aria-describedby="delete-account-description"
        aria-labelledby="delete-account-title"
        className="pantry-dialog pantry-dialog-compact"
        onCancel={(event) => {
          if (submittingRef.current) {
            event.preventDefault();
          }
        }}
        onClose={() => triggerRef.current?.focus()}
        ref={dialogRef}
      >
        <form className="space-y-5 p-5 sm:p-7" onSubmit={handleSubmit}>
          <h2 className="[font-family:Georgia,serif] text-2xl font-bold" id="delete-account-title">
            Delete your account?
          </h2>
          <p className="text-sm leading-6 text-[#4e5c52]" id="delete-account-description">
            This permanently deletes your account, recipes, pantry, meal plans, and grocery lists. It
            can&apos;t be undone, and you would need a new invitation to return.
          </p>
          <PasswordField id="delete-account-password" label="Enter your password to confirm" onChange={(value) => { setError(null); setPassword(value); }} value={password} />
          {error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
          <div className="flex flex-wrap justify-end gap-3">
            <button className="pantry-button-secondary" disabled={isSubmitting} onClick={closeDialog} type="button">
              Keep account
            </button>
            <button className="pantry-button-destructive" disabled={isSubmitting || !password} type="submit">
              {isSubmitting ? "Deleting..." : "Delete account"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
