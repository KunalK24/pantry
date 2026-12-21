import { router } from "expo-router";
import { useState } from "react";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/session";
import { accountErrorMessage, AccountButton, AccountField, AccountFields, AccountForm, AccountMessage } from "@/components/AccountForm";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function DeleteAccountScreen() {
  const { session, deleteAccount, clearSession } = useAuth();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <SignedOutRedirect />;

  async function submit() {
    if (submitting || !password) return;
    setSubmitting(true);
    setError(null);
    try {
      await deleteAccount(password);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(accountErrorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <AccountForm
      description={`This permanently deletes ${session.user.email} and all its recipes, pantry items, meal plans, and grocery lists. It can’t be undone.`}
      onBack={() => router.canGoBack() ? router.back() : router.replace("/settings")}
      title="Delete your account?"
    >
      <AccountFields><AccountField
        autoComplete="current-password"
        label="Enter your password to confirm"
        onChangeText={(value) => { setPassword(value); setError(null); }}
        secureTextEntry
        textContentType="password"
        value={password}
      /></AccountFields>
      {error ? <AccountMessage kind="error">{error}</AccountMessage> : null}
      <AccountButton busy={submitting} destructive disabled={!password} label="Delete account" onPress={() => void submit()} />
    </AccountForm>
  );
}
