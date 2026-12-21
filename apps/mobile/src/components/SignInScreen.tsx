import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAuth } from "@/auth/session";
import { AccountButton, AccountField, AccountFields, AccountForm, AccountLink, AccountMessage } from "@/components/AccountForm";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

export default function SignInScreen() {
  const { signIn, signOutNotice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (submitting) return;
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AccountForm
      title="Pantry"
      description="Plan meals around what’s already in your kitchen."
      mark={<View style={styles.mark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SymbolView name={{ ios: "leaf.fill", android: "eco", web: "eco" }} tintColor={colors.onPrimary} size={26} />
      </View>}
      footer={<View style={styles.footer}>
        <Text style={styles.footerText}>New to Pantry?</Text>
        <AccountLink label="Create an account" onPress={() => router.push("/sign-up")} />
      </View>}
    >
      {signOutNotice ? <AccountMessage kind={signOutNotice.kind === "unconfirmed" ? "error" : "success"}>{signOutNotice.message}</AccountMessage> : null}
      <AccountFields>
        <AccountField
          autoComplete="email"
          keyboardType="email-address"
          label="Email"
          onChangeText={setEmail}
          placeholder="you@example.com"
          returnKeyType="next"
          textContentType="username"
          value={email}
        />
        <AccountField
          autoComplete="password"
          label="Password"
          onChangeText={setPassword}
          onSubmitEditing={() => void submit()}
          returnKeyType="go"
          secureTextEntry
          textContentType="password"
          trailing={<AccountLink label="Forgot?" onPress={() => router.push("/forgot-password")} />}
          value={password}
        />
      </AccountFields>
      {error ? <AccountMessage kind="error">{error}</AccountMessage> : null}
      <AccountButton busy={submitting} label="Sign in" onPress={() => void submit()} />
    </AccountForm>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 16, height: 52, justifyContent: "center", marginBottom: 8, width: 52 },
  footer: { alignItems: "center", flexDirection: "row", gap: 6 },
  footerText: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15 },
});
