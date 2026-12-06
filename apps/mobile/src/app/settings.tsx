import { Link, Redirect, router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/auth/session";

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (!session) return <Redirect href="/" />;

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace("/recipes")} style={styles.back}>
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.section}>Account</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Signed in as</Text>
          <Text style={styles.value}>{session.user.email}</Text>
        </View>
        <Link href="/connection" asChild>
          <Pressable accessibilityRole="button" style={styles.row}>
            <Text style={styles.rowText}>Server connection</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Link>
        <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void handleSignOut()} style={styles.signOut}>
          {signingOut ? <ActivityIndicator color="#a12f2f" /> : <Text style={styles.signOutText}>Sign out</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flex: 1, gap: 16, padding: 24 },
  back: { alignSelf: "flex-start", paddingVertical: 8 },
  backText: { color: "#35644f", fontSize: 16, fontWeight: "600" },
  title: { color: "#244c38", fontSize: 32, fontWeight: "700" },
  section: { color: "#526354", fontSize: 14, fontWeight: "700", marginTop: 8, textTransform: "uppercase" },
  card: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 4, padding: 16 },
  label: { color: "#526354", fontSize: 14 },
  value: { color: "#263d2d", fontSize: 17, fontWeight: "600" },
  row: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", minHeight: 52, paddingHorizontal: 16 },
  rowText: { color: "#263d2d", fontSize: 16, fontWeight: "600" },
  chevron: { color: "#526354", fontSize: 26 },
  signOut: { alignItems: "center", alignSelf: "flex-start", minHeight: 48, justifyContent: "center", marginTop: 8, paddingHorizontal: 4 },
  signOutText: { color: "#a12f2f", fontSize: 16, fontWeight: "600" },
});
