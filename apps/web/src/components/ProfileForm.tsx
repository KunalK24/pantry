"use client";

import { accountNameError, cleanAccountName, MAX_NAME_LENGTH, type AccountUser } from "@pantry/shared/account";
import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";

import { accountInputClasses } from "@/components/PasswordField";
import ProfilePhotoField from "@/components/ProfilePhotoField";
import { saveProfile } from "@/lib/account-request";

/** Changes the name and photo. `onDone` is called after the name is saved. */
export default function ProfileForm({ user: initialUser, onDone }: { user: AccountUser; onDone?: () => void }) {
  const router = useRouter();
  const submittingRef = useRef(false);
  const [user, setUser] = useState(initialUser);
  const [name, setName] = useState(initialUser.name ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function showSaved(next: AccountUser) {
    setUser(next);
    // The Account page shows the name and photo from the server.
    router.refresh();
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    const nameError = accountNameError(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    setIsSaved(false);
    const result = await saveProfile("/api/account/profile", "PATCH", { name: cleanAccountName(name) });
    submittingRef.current = false;
    setIsSubmitting(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setName(result.user.name ?? "");
    setIsSaved(true);
    showSaved(result.user);
    onDone?.();
  }

  return (
    <div className="max-w-md space-y-5">
      <ProfilePhotoField onSaved={showSaved} user={user} />
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label className="text-sm font-bold text-[#334238]" htmlFor="profile-name">Name</label>
          <input
            autoComplete="name"
            className={accountInputClasses}
            disabled={isSubmitting}
            id="profile-name"
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => { setError(null); setIsSaved(false); setName(event.target.value); }}
            required
            type="text"
            value={name}
          />
        </div>
        {error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
        {isSaved ? <p className="text-sm font-semibold text-[#285843]" role="status">Name saved.</p> : null}
        <button className="pantry-button-primary" disabled={isSubmitting} type="submit">
          {isSubmitting ? "Saving..." : "Save name"}
        </button>
      </form>
    </div>
  );
}
