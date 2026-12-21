import { router } from "expo-router";
import { useState } from "react";

import { postJson } from "@/api/client";
import { accountErrorMessage, AccountButton, AccountField, AccountFields, AccountForm, AccountMessage } from "@/components/AccountForm";

function isAccepted(value: unknown): value is { message: string } {
  return typeof value === "object" && value !== null && "message" in value && typeof value.message === "string";
}

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (submitting) return;
    const address = email.trim();
    if (!address.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await postJson("/api/auth/password-reset", { email: address }, isAccepted);
      setSentTo(address);
    } catch (caught) {
      setError(accountErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AccountForm
      description={sentTo ? undefined : "Enter your account email and we’ll send you a link to choose a new password."}
      onBack={() => router.canGoBack() ? router.back() : router.replace("/")}
      title={sentTo ? "Check your email" : "Reset your password"}
    >
      {sentTo ? (
        <AccountMessage kind="success">
          {`If ${sentTo} has a Pantry account, we’ve emailed a link to reset the password. It works once and expires in one hour.`}
        </AccountMessage>
      ) : (
        <>
          <AccountFields><AccountField
            autoComplete="email"
            keyboardType="email-address"
            label="Email"
            onChangeText={setEmail}
            onSubmitEditing={() => void submit()}
            placeholder="you@example.com"
            textContentType="username"
            value={email}
          /></AccountFields>
          {error ? <AccountMessage kind="error">{error}</AccountMessage> : null}
          <AccountButton busy={submitting} label="Send reset link" onPress={() => void submit()} />
        </>
      )}
    </AccountForm>
  );
}
