"use client";

import { clientFetch } from "@/lib/client-cache";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type SubmitEvent } from "react";

import { postAuthDestination } from "@/lib/first-use-guide";

type AuthStatus = {
  type: "error";
  message: string;
} | null;

function authErrorMessage(payload: unknown, status: number) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  if (status === 401) {
    return "Invalid email or password.";
  }

  return "Unable to sign in. Please try again.";
}

const inputClasses =
  "mt-1 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2.5 text-sm text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]";

export default function SignInForm() {
  const router = useRouter();
  const submittingRef = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<AuthStatus>(null);

  function updateField(setter: (value: string) => void, value: string) {
    setStatus(null);
    setter(value);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    setStatus(null);

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setStatus({
        type: "error",
        message: "Enter your email and password to sign in.",
      });
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await clientFetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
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
      const query = new URLSearchParams(window.location.search);
      // Only this one page is accepted, so a link cannot send someone elsewhere after signing in.
      router.push(query.get("next") === "invite" ? "/friends/invite" : postAuthDestination(payload, query.get("guide") === "1"));
      router.refresh();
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

  return (
    <form className="w-full space-y-6" onSubmit={handleSubmit}>
      <fieldset className="space-y-6" disabled={isSubmitting}>
        <legend className="[font-family:Georgia,serif] text-4xl font-bold leading-none tracking-[-0.03em] text-[#24342b]">
          Sign in
        </legend>

        <p className="text-sm text-[#6f7a71]">
          Access your recipes, pantry, meal plans, and grocery list.
        </p>

        <div>
          <label
            className="text-sm font-bold text-[#334238]"
            htmlFor="sign-in-email"
          >
            Email
          </label>
          <input
            autoComplete="email"
            className={inputClasses}
            id="sign-in-email"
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
            htmlFor="sign-in-password"
          >
            Password
          </label>
          <input
            autoComplete="current-password"
            className={inputClasses}
            id="sign-in-password"
            name="password"
            onChange={(event) => updateField(setPassword, event.target.value)}
            required
            type="password"
            value={password}
          />
          <Link
            className="mt-2 inline-block text-sm font-bold text-[#35644f] max-sm:-mb-2 max-sm:mt-0 max-sm:py-2 underline-offset-4 hover:underline"
            href="/forgot-password"
          >
            Forgot your password?
          </Link>
        </div>

        <button
          className="pantry-button-primary"
          type="submit"
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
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
        Have an invitation? Open the link in your approval email to create your account.
      </p>
    </form>
  );
}
