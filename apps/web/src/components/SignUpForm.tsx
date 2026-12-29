"use client";

import { accountNameError, cleanAccountName, isAccountResponse, MAX_NAME_LENGTH, type AccountUser } from "@pantry/shared/account";

import { clientFetch } from "@/lib/client-cache";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";

import ProfilePhotoField from "@/components/ProfilePhotoField";
import { postAuthDestination } from "@/lib/first-use-guide";

type AuthStatus = {
  type: "error";
  message: string;
} | null;

function authErrorMessage(payload: unknown, status: number) {
  if (status === 403) {
    return "This invitation is invalid or has expired. Please request access again.";
  }

  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  if (status === 409) {
    return "That email is already registered.";
  }

  return "Unable to create your account. Please try again.";
}

/** Moves screen readers to the photo step. Kept outside the component so it runs only when the heading appears. */
function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

const inputClasses =
  "mt-1 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2.5 text-sm text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]";

export default function SignUpForm({ inviteToken }: { inviteToken: string | null }) {
  const router = useRouter();
  const submittingRef = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<AuthStatus>(null);
  const [newUser, setNewUser] = useState<AccountUser | null>(null);
  const [isPhotoBusy, setIsPhotoBusy] = useState(false);

  function updateField(setter: (value: string) => void, value: string) {
    setStatus(null);
    setter(value);
  }

  function openPantry(payload: unknown) {
    const forceGuide = new URLSearchParams(window.location.search).get("guide") === "1";
    router.push(postAuthDestination(payload, forceGuide));
    router.refresh();
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setStatus(null);

    const trimmedEmail = email.trim();

    if (!inviteToken || !trimmedEmail || !password) {
      setStatus({
        type: "error",
        message: "Open your invitation link and enter an email and password to create your account.",
      });
      return;
    }

    const nameError = accountNameError(name);
    if (nameError) {
      setStatus({ type: "error", message: nameError });
      return;
    }

    if (password.length < 8) {
      setStatus({
        type: "error",
        message: "Password must be at least 8 characters.",
      });
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await clientFetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanAccountName(name), email: trimmedEmail, password, inviteToken }),
      });

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setStatus({
          type: "error",
          message: authErrorMessage(payload, response.status),
        });
        return;
      }

      const payload: unknown = await response.json().catch(() => null);
      if (isAccountResponse(payload)) {
        setNewUser(payload.user);
      } else {
        openPantry(payload);
      }
    } catch {
      setStatus({
        type: "error",
        message: "Unable to reach the server. Please try again.",
      });
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  if (newUser) {
    return (
      <div data-signed-up className="space-y-6">
        <h1 className="[font-family:Georgia,serif] text-4xl font-bold leading-none tracking-[-0.03em] text-[#24342b] outline-none" ref={focusHeading} tabIndex={-1}>
          {newUser.photoVersion ? "Looking good" : "Add a photo?"}
        </h1>
        <p className="text-sm leading-6 text-[#6f7a71] [overflow-wrap:anywhere]">
          Welcome to Pantry, {newUser.name}. You can change your photo in Account any time.
        </p>
        <ProfilePhotoField isMainAction onBusyChange={setIsPhotoBusy} onSaved={setNewUser} user={newUser} />
        <button
          className={newUser.photoVersion ? "pantry-button-primary" : "pantry-button-secondary"}
          disabled={isPhotoBusy}
          onClick={() => openPantry({ user: newUser })}
          type="button"
        >
          {newUser.photoVersion ? "Continue" : "Skip for now"}
        </button>
      </div>
    );
  }

  if (!inviteToken) {
    return (
      <div className="space-y-5">
        <h1 className="[font-family:Georgia,serif] text-4xl font-bold leading-none tracking-[-0.03em] text-[#24342b]">
          Create account
        </h1>
        <p className="text-sm leading-6 text-[#6f7a71]">
          Pantry account creation is by invitation. If you were approved, open
          the invitation link in your email. Invitations expire after seven days.
        </p>
        <p className="text-sm text-[#6f7a71]">
          Already have an account?{" "}
          <Link
            className="font-bold text-[#35644f] underline-offset-4 hover:underline"
            href="/sign-in"
          >
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form className="w-full space-y-6" onSubmit={handleSubmit}>
      <fieldset className="space-y-6" disabled={isSubmitting}>
        <legend className="[font-family:Georgia,serif] text-4xl font-bold leading-none tracking-[-0.03em] text-[#24342b]">
          Create account
        </legend>

        <p className="text-sm text-[#6f7a71]">
          Use the email address that received your invitation. This link expires
          seven days after approval and can be used once.
        </p>

        <div>
          <label
            className="text-sm font-bold text-[#334238]"
            htmlFor="sign-up-name"
          >
            Name
          </label>
          <input
            autoComplete="name"
            className={inputClasses}
            id="sign-up-name"
            maxLength={MAX_NAME_LENGTH}
            name="name"
            onChange={(event) => updateField(setName, event.target.value)}
            required
            type="text"
            value={name}
          />
        </div>

        <div>
          <label
            className="text-sm font-bold text-[#334238]"
            htmlFor="sign-up-email"
          >
            Email
          </label>
          <input
            autoComplete="email"
            className={inputClasses}
            id="sign-up-email"
            name="email"
            onChange={(event) => updateField(setEmail, event.target.value)}
            required
            type="email"
            value={email}
          />
        </div>

        <div>
          <label
            className="text-sm font-bold text-[#334238]"
            htmlFor="sign-up-password"
          >
            Password
          </label>
          <input
            aria-describedby="sign-up-password-hint"
            autoComplete="new-password"
            className={inputClasses}
            id="sign-up-password"
            minLength={8}
            name="password"
            onChange={(event) => updateField(setPassword, event.target.value)}
            required
            type="password"
            value={password}
          />
          <p
            className="mt-2 text-xs text-[#6f7a71]"
            id="sign-up-password-hint"
          >
            Use at least 8 characters.
          </p>
        </div>

        <button
          className="pantry-button-primary"
          type="submit"
        >
          {isSubmitting ? "Creating account..." : "Create account"}
        </button>
      </fieldset>

      {status ? (
        <p
          className="text-sm font-semibold text-[#9b4f40]"
          role="alert"
        >
          {status.message}
        </p>
      ) : null}

      <p className="text-sm text-[#6f7a71]">
        Already have an account?{" "}
        <Link
          className="font-bold text-[#35644f] underline-offset-4 hover:underline"
          href="/sign-in"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
