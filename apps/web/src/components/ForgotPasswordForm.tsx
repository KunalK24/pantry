"use client";

import Link from "next/link";
import { useRef, useState, type SubmitEvent } from "react";

import { accountInputClasses } from "@/components/PasswordField";
import { postAccountRequest } from "@/lib/account-request";

export default function ForgotPasswordForm() {
  const submittingRef = useRef(false);
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    const address = email.trim();
    const message = await postAccountRequest("/api/auth/password-reset", { email: address });
    submittingRef.current = false;
    setIsSubmitting(false);
    if (message) {
      setError(message);
    } else {
      setSentTo(address);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="[font-family:Georgia,serif] text-4xl font-bold leading-none tracking-[-0.03em]">Reset your password</h1>
      {sentTo ? (
        <p className="text-sm leading-6 text-[#4e5c52]" role="status">
          If <strong>{sentTo}</strong> has a Pantry account, we&apos;ve emailed a link to reset the
          password. It works once and expires in one hour. Check your spam folder if you don&apos;t see it.
        </p>
      ) : (
        <form className="space-y-6" onSubmit={handleSubmit}>
          <p className="text-sm text-[#6f7a71]">
            Enter your account email and we&apos;ll send you a link to choose a new password.
          </p>
          <div>
            <label className="text-sm font-bold text-[#334238]" htmlFor="forgot-password-email">Email</label>
            <input
              autoComplete="email"
              className={accountInputClasses}
              disabled={isSubmitting}
              id="forgot-password-email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </div>
          {error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
          <button className="pantry-button-primary" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
      <Link className="inline-block text-sm font-bold text-[#35644f] underline-offset-4 hover:underline" href="/sign-in">
        Back to sign in
      </Link>
    </div>
  );
}
