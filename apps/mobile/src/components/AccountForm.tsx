import { type ReactNode } from "react";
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
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { sansFont, serifFont } from "@/theme/typography";

export function accountErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status !== 500) return error.message;
  return "Something went wrong. Please try again later.";
}

export function AccountForm({ title, description, onBack, children }: {
  title: string;
  description?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {description ? <Text style={styles.description}>{description}</Text> : null}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AccountField({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} style={styles.input} {...input} />
    </View>
  );
}

export function AccountMessage({ kind, children }: { kind: "error" | "success"; children: ReactNode }) {
  return <Text accessibilityRole="alert" style={kind === "error" ? styles.error : styles.success}>{children}</Text>;
}

export function AccountButton({ label, busy, disabled = false, destructive = false, onPress }: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  destructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={[styles.button, destructive && styles.destructive, (busy || disabled) && styles.disabled]}
    >
      {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, gap: 16, padding: 24 },
  back: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  backText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  title: { color: "#244c38", fontFamily: serifFont, fontSize: 30, fontWeight: "700" },
  description: { color: "#37483e", fontFamily: sansFont, fontSize: 16, lineHeight: 23 },
  field: { gap: 8 },
  label: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  input: { backgroundColor: "#ffffff", borderColor: "#cbd5cb", borderRadius: 12, borderWidth: 1, fontFamily: sansFont, fontSize: 17, minHeight: 52, paddingHorizontal: 14 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  success: { color: "#24583a", fontFamily: sansFont, fontSize: 16, fontWeight: "600", lineHeight: 23 },
  button: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 12, justifyContent: "center", minHeight: 52 },
  destructive: { backgroundColor: "#a12f2f" },
  buttonText: { color: "#ffffff", fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  disabled: { opacity: 0.55 },
});
