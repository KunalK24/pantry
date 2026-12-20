import { Link, Redirect, router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/auth/session";
import { sansFont, serifFont } from "@/theme/typography";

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

  function closeSettings() {
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close Settings" onPress={closeSettings} style={styles.back}>
          <Text style={styles.backText}>Done</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.section}>Account</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Signed in as</Text>
          <Text style={styles.value}>{session.user.email}</Text>
        </View>
        <Link href="/change-password" asChild>
          <Pressable accessibilityRole="button" style={styles.row}>
            <Text style={styles.rowText}>Change password</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Link>
        <Link href="/connection" asChild>
          <Pressable accessibilityRole="button" style={styles.row}>
            <Text style={styles.rowText}>Server connection</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Link>
        <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void handleSignOut()} style={styles.signOut}>
          {signingOut ? <ActivityIndicator color="#a12f2f" /> : <Text style={styles.signOutText}>Sign out</Text>}
        </Pressable>
        <Link href="/delete-account" asChild>
          <Pressable accessibilityRole="button" style={styles.deleteAccount}>
            <Text style={styles.deleteAccountText}>Delete account</Text>
          </Pressable>
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, gap: 16, padding: 24 },
  back: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  backText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  title: { color: "#244c38", fontFamily: serifFont, fontSize: 30, fontWeight: "700" },
  section: { color: "#526354", fontFamily: sansFont, fontSize: 14, fontWeight: "700", marginTop: 8, textTransform: "uppercase" },
  card: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 4, padding: 16 },
  label: { color: "#526354", fontFamily: sansFont, fontSize: 14 },
  value: { color: "#263d2d", fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  row: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", minHeight: 52, paddingHorizontal: 16 },
  rowText: { color: "#263d2d", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  chevron: { color: "#526354", fontFamily: sansFont, fontSize: 26 },
  signOut: { alignItems: "center", alignSelf: "flex-start", minHeight: 48, justifyContent: "center", marginTop: 8, paddingHorizontal: 4 },
  deleteAccount: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  deleteAccountText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 14, textDecorationLine: "underline" },
  signOutText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
});
