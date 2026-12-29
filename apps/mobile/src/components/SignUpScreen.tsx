import { accountNameError, cleanAccountName } from "@pantry/shared/account";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/session";
import { AccountButton, AccountField, AccountFields, AccountForm, AccountLink, AccountMessage } from "@/components/AccountForm";
import { openLegalPage } from "@/privacy/legal-links";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (submitting) return;
    const nameError = accountNameError(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8 || password.length > 200) {
      setError("Password must be between 8 and 200 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signUp(cleanAccountName(name), normalizedEmail, password);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 403) {
        setError("New accounts aren’t open yet. Check back soon.");
      } else if (caught instanceof ApiError && caught.status === 409) {
        setError("This email is already registered. Sign in instead.");
      } else {
        setError(caught instanceof Error ? caught.message : "Unable to create account. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const back = () => router.canGoBack() ? router.back() : router.replace("/");
  return (
    <AccountForm
      title="Create account"
      description="Keep your recipes, pantry and grocery lists in one place."
      onBack={back}
      footer={<View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <AccountLink label="Sign in" onPress={back} />
      </View>}
    >
      <AccountFields>
        <AccountField
          autoCapitalize="words"
          autoComplete="name"
          label="Name"
          onChangeText={(value) => { setName(value); setError(null); }}
          placeholder="What should we call you?"
          returnKeyType="next"
          textContentType="name"
          value={name}
        />
        <AccountField
          autoComplete="email"
          keyboardType="email-address"
          label="Email"
          onChangeText={(value) => { setEmail(value); setError(null); }}
          placeholder="you@example.com"
          returnKeyType="next"
          textContentType="username"
          value={email}
        />
        <AccountField
          autoComplete="new-password"
          label="Password"
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          returnKeyType="next"
          secureTextEntry
          textContentType="newPassword"
          value={password}
        />
        <AccountField
          autoComplete="new-password"
          label="Confirm password"
          onChangeText={setConfirmation}
          onSubmitEditing={() => void submit()}
          returnKeyType="go"
          secureTextEntry
          textContentType="newPassword"
          value={confirmation}
        />
      </AccountFields>
      {error ? <AccountMessage kind="error">{error}</AccountMessage> : null}
      <Text style={styles.agreement}>
        By creating an account, you confirm you’re 18 or over and agree to the{" "}
        <Text accessibilityRole="link" onPress={() => void openLegalPage("/terms")} style={styles.agreementLink}>terms</Text> and{" "}
        <Text accessibilityRole="link" onPress={() => void openLegalPage("/privacy")} style={styles.agreementLink}>privacy policy</Text>.
      </Text>
      <AccountButton busy={submitting} label="Create account" onPress={() => void submit()} />
    </AccountForm>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: "center", flexDirection: "row", gap: 6 },
  footerText: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15 },
  agreement: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  agreementLink: { color: colors.primary, fontWeight: "600" },
});
