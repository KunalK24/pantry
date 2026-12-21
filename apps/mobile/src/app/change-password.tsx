import { router } from "expo-router";
import { useState } from "react";

import { ApiError, postNoContent } from "@/api/client";
import { useAuth } from "@/auth/session";
import { accountErrorMessage, AccountButton, AccountField, AccountFields, AccountForm, AccountMessage } from "@/components/AccountForm";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function ChangePasswordScreen() {
  const { session, clearSession } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <SignedOutRedirect />;
  const { token } = session;

  async function submit() {
    if (submitting) return;
    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 200) {
      setError("Use a new password of 8 to 200 characters.");
      return;
    }
    if (newPassword !== confirmation) {
      setError("The new passwords don’t match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await postNoContent("/api/account/password", token, { currentPassword, newPassword });
      setSaved(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(accountErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AccountForm
      description={saved ? undefined : "Changing your password signs out your other devices."}
      onBack={() => router.canGoBack() ? router.back() : router.replace("/settings")}
      title={saved ? "Password changed" : "Change password"}
    >
      {saved ? (
        <AccountMessage kind="success">Your other devices have been signed out.</AccountMessage>
      ) : (
        <>
          <AccountFields>
            <AccountField autoComplete="current-password" label="Current password" onChangeText={setCurrentPassword} secureTextEntry textContentType="password" value={currentPassword} />
          <AccountField autoComplete="new-password" label="New password" onChangeText={setNewPassword} placeholder="At least 8 characters" secureTextEntry textContentType="newPassword" value={newPassword} />
          <AccountField autoComplete="new-password" label="Confirm new password" onChangeText={setConfirmation} onSubmitEditing={() => void submit()} secureTextEntry textContentType="newPassword" value={confirmation} />
          </AccountFields>
          {error ? <AccountMessage kind="error">{error}</AccountMessage> : null}
          <AccountButton busy={submitting} label="Save new password" onPress={() => void submit()} />
        </>
      )}
    </AccountForm>
  );
}
