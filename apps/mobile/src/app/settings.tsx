import Constants from "expo-constants";
import { Redirect, router } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/auth/session";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

/** One tappable settings row with an icon, a label, and a chevron when it opens another screen. */
function Row({ icon, label, tone = "default", busy = false, chevron = true, first = false, onPress }: {
  icon: SymbolViewProps["name"];
  label: string;
  tone?: "default" | "danger";
  busy?: boolean;
  chevron?: boolean;
  first?: boolean;
  onPress: () => void;
}) {
  const color = tone === "danger" ? colors.danger : colors.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy }} disabled={busy} onPress={onPress}
    style={({ pressed }) => [styles.row, !first && styles.divider, pressed && styles.pressed]}>
    <View style={[styles.icon, tone === "danger" && styles.iconDanger]}>
      <SymbolView name={icon} tintColor={tone === "danger" ? colors.danger : colors.primary} size={16} weight="semibold" />
    </View>
    <Text style={[styles.rowText, { color }]}>{label}</Text>
    {busy ? <ActivityIndicator color={color} /> : chevron
      ? <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.textMuted} size={13} weight="semibold" />
      : null}
  </Pressable>;
}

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

  const version = Constants.expoConfig?.version;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close Settings" hitSlop={8} onPress={closeSettings} style={styles.done}>
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Settings</Text>

        <View style={styles.account}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{session.user.email.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.grow}>
            <Text style={styles.muted}>Signed in as</Text>
            <Text numberOfLines={1} style={styles.email}>{session.user.email}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Account</Text>
          <View style={styles.card}>
            <Row first icon={{ ios: "key", android: "key", web: "key" }} label="Change password" onPress={() => router.push("/change-password")} />
            <Row icon={{ ios: "rectangle.portrait.and.arrow.right", android: "logout", web: "logout" }} label="Sign out" chevron={false}
              busy={signingOut} onPress={() => void handleSignOut()} />
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.card}>
            <Row first tone="danger" icon={{ ios: "trash", android: "delete", web: "delete" }} label="Delete account" onPress={() => router.push("/delete-account")} />
          </View>
          <Text style={styles.hint}>Deletes your recipes, pantry, plans and lists for good.</Text>
        </View>

        {version ? <Text style={styles.version}>Pantry {version}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  header: { alignItems: "flex-end", minHeight: 52, paddingHorizontal: 20 },
  done: { justifyContent: "center", minHeight: 44 },
  doneText: { color: colors.primary, fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  content: { gap: 24, paddingBottom: 40, paddingHorizontal: 20 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 34, fontWeight: "700", paddingHorizontal: 4 },
  account: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 16, flexDirection: "row", gap: 14, padding: 14 },
  avatar: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 24, height: 48, justifyContent: "center", width: 48 },
  avatarText: { color: colors.onPrimary, fontFamily: serifFont, fontSize: 22, fontWeight: "700" },
  grow: { flex: 1 },
  muted: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  email: { color: colors.text, fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  section: { gap: 8 },
  sectionTitle: {
    color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "700", letterSpacing: 0.4, paddingHorizontal: 4, textTransform: "uppercase",
  },
  card: { backgroundColor: colors.surface, borderRadius: 16, paddingLeft: 14 },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 52, paddingRight: 14 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
  icon: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 8, height: 30, justifyContent: "center", width: 30 },
  iconDanger: { backgroundColor: colors.dangerSoft },
  rowText: { flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "500" },
  hint: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  version: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, textAlign: "center" },
});
