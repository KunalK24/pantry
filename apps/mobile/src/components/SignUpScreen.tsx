import { Link } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/session";
import { sansFont, serifFont } from "@/theme/typography";

const inviteTokenPattern = /^[A-Za-z0-9_-]{43}$/;

function invitationToken(value: string) {
  const trimmed = value.trim();
  if (inviteTokenPattern.test(trimmed)) return trimmed;
  try {
    const token = new URL(trimmed).searchParams.get("invite");
    return token && inviteTokenPattern.test(token) ? token : null;
  } catch {
    return null;
  }
}

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const [invitation, setInvitation] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (submitting) return;
    const inviteToken = invitationToken(invitation);
    if (!inviteToken) {
      setError("Paste the invitation link or code from your email.");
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
      await signUp(normalizedEmail, password, inviteToken);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 403) {
        setError("Invitation is invalid or expired. Check the link in your email.");
      } else if (caught instanceof ApiError && caught.status === 409) {
        setError("This email is already registered. Sign in instead.");
      } else {
        setError(caught instanceof Error ? caught.message : "Unable to create account. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>Create your account with an invitation.</Text>
          <View style={styles.form}>
            <Text style={styles.label}>Invitation link or code</Text>
            <TextInput
              accessibilityLabel="Invitation link or code"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(value) => { setInvitation(value); setError(null); }}
              placeholder="Paste your invitation"
              style={styles.input}
              value={invitation}
            />
            <Text style={styles.label}>Email</Text>
            <TextInput
              accessibilityLabel="Email"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="you@example.com"
              style={styles.input}
              textContentType="username"
              value={email}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              accessibilityLabel="Password"
              autoComplete="new-password"
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              secureTextEntry
              style={styles.input}
              textContentType="newPassword"
              value={password}
            />
            <Text style={styles.label}>Confirm password</Text>
            <TextInput
              accessibilityLabel="Confirm password"
              autoComplete="new-password"
              onChangeText={setConfirmation}
              onSubmitEditing={() => void submit()}
              placeholder="Enter password again"
              secureTextEntry
              style={styles.input}
              textContentType="newPassword"
              value={confirmation}
            />
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => void submit()}
              style={[styles.button, submitting && styles.disabled]}
            >
              {submitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Create account</Text>}
            </Pressable>
          </View>
          <Link href="/" asChild>
            <Pressable accessibilityRole="button" style={styles.signInLink}>
              <Text style={styles.linkText}>Already have an account? Sign in</Text>
            </Pressable>
          </Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 12 },
  title: { color: "#244c38", fontFamily: serifFont, fontSize: 38, fontWeight: "700" },
  subtitle: { color: "#37483e", fontFamily: sansFont, fontSize: 17, lineHeight: 25 },
  form: { gap: 10, marginTop: 22 },
  label: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  input: { backgroundColor: "#ffffff", borderColor: "#cbd5cb", borderWidth: 1, borderRadius: 12, fontFamily: sansFont, fontSize: 17, minHeight: 52, paddingHorizontal: 14 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  button: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 12, justifyContent: "center", marginTop: 10, minHeight: 52 },
  buttonText: { color: "#ffffff", fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  disabled: { opacity: 0.55 },
  signInLink: { alignSelf: "flex-start", marginTop: 12, paddingVertical: 10 },
  linkText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
});
