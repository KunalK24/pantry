import { isHomeResponse, type HomeResponse } from "@pantry/shared/home";
import Constants from "expo-constants";
import { Redirect, router, Stack, useFocusEffect } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth } from "@/auth/session";
import AiConsentSheet from "@/components/AiConsentSheet";
import AccountFriends from "@/components/friends/AccountFriends";
import ProfileAvatar from "@/components/ProfileAvatar";
import ExpiryReminderRow from "@/components/reminders/ExpiryReminderRow";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { hasAiConsent, setAiConsent } from "@/privacy/ai-consent";
import { openLegalPage } from "@/privacy/legal-links";
import { localDateKey } from "@/recipes/cooking";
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

/** How much is saved in one part of the kitchen. Opens that tab. */
function Stat({ count, label, href }: { count: number | null; label: string; href: "/recipes" | "/pantry" }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${count ?? ""} ${label}`.trim()} accessibilityHint="Opens this tab."
    onPress={() => router.dismissTo(href)} style={({ pressed }) => [styles.stat, pressed && styles.pressed]}>
    <Text maxFontSizeMultiplier={1.4} style={styles.statCount}>{count ?? "–"}</Text>
    <Text maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit style={styles.statLabel}>{label}</Text>
  </Pressable>;
}

function closeAccount() {
  if (router.canGoBack()) router.back();
  else router.replace("/home");
}

export default function AccountScreen() {
  const { session, signOut, clearSession } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [showAiConsent, setShowAiConsent] = useState(false);
  const insets = useSafeAreaInsets();
  const token = session?.token;
  // The same request as Home, so the counts are usually here already.
  const path = `/api/home?date=${localDateKey(new Date())}` as const;
  const [home, setHome] = useState<HomeResponse | null>(() => token ? peekJson(path, isHomeResponse, token) : null);

  useFocusEffect(useCallback(() => {
    if (!token) return;
    let active = true;
    getJson(path, isHomeResponse, token).then((result) => { if (active) setHome(result); }, (caught: unknown) => {
      // The counts are a nicety: without them the rest of the page still works.
      if (active && caught instanceof ApiError && caught.status === 401) clearSession();
    });
    return () => { active = false; };
  }, [clearSession, path, token]));

  if (!session) return <Redirect href="/" />;

  const userId = session.user.id;
  function answerAiConsent(allowed: boolean) {
    const saved = setAiConsent(userId, allowed);
    setShowAiConsent(false);
    if (!saved) Alert.alert("Your answer couldn’t be saved", "Pantry will use it until you close the app. Check it again next time.");
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  const version = Constants.expoConfig?.version;
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ statusBarStyle: "light" }} />
      <ScreenHeader tone="home" foods={["books", "jar"]} title="Account"
        actions={<HeaderButton icon={{ ios: "xmark", android: "close", web: "close" }} label="Close" onPress={closeAccount} />} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.profile}>
          <View style={styles.identity}>
            <ProfileAvatar user={session.user} token={session.token} size={56} />
            <View style={styles.grow}>
              <Text numberOfLines={2} style={styles.name}>{session.user.name ?? "Add your name"}</Text>
              <Text numberOfLines={2} style={styles.muted}>{session.user.email}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" hitSlop={6} onPress={() => router.push("/edit-profile")}
              style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={1.4} style={styles.editText}>Edit</Text>
            </Pressable>
          </View>
          <View style={styles.stats}>
            <Stat count={home?.recipeCount ?? null} label="Recipes" href="/recipes" />
            <Stat count={home?.pantryCount ?? null} label="Pantry items" href="/pantry" />
          </View>
        </View>

        <AccountFriends session={session} />

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Settings</Text>
          <View style={styles.card}>
            <Row first icon={{ ios: "key", android: "key", web: "key" }} label="Change password" onPress={() => router.push("/change-password")} />
            <Row icon={{ ios: "sparkles", android: "auto_awesome", web: "auto_awesome" }} label="AI imports" onPress={() => setShowAiConsent(true)} />
            <ExpiryReminderRow userId={userId} />
            <Row icon={{ ios: "checklist", android: "checklist", web: "checklist" }} label="Staples" onPress={() => router.push("/staples")} />
            <Row icon={{ ios: "questionmark", android: "question_mark", web: "question_mark" }} label="How to use Pantry" onPress={() => router.push("/guide")} />
            <Row icon={{ ios: "rectangle.portrait.and.arrow.right", android: "logout", web: "logout" }} label="Sign out" chevron={false}
              busy={signingOut} onPress={() => void handleSignOut()} />
          </View>
        </View>

        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Help and privacy</Text>
          <View style={styles.card}>
            <Row first icon={{ ios: "envelope", android: "mail", web: "mail" }} label="Get support" onPress={() => void openLegalPage("/support")} />
            <Row icon={{ ios: "hand.raised", android: "privacy_tip", web: "privacy_tip" }} label="Privacy policy" onPress={() => void openLegalPage("/privacy")} />
            <Row icon={{ ios: "doc.text", android: "description", web: "description" }} label="Terms of use" onPress={() => void openLegalPage("/terms")} />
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
      {showAiConsent ? <AiConsentSheet allowed={hasAiConsent(userId)} onAllow={() => answerAiConsent(true)}
        onDecline={() => answerAiConsent(false)} onClose={() => setShowAiConsent(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 24, paddingHorizontal: 20, paddingTop: 20 },
  profile: { backgroundColor: colors.sage, borderRadius: 24, gap: 14, padding: 14 },
  identity: { alignItems: "center", flexDirection: "row", gap: 14 },
  stats: { flexDirection: "row", gap: 8 },
  stat: { alignItems: "center", backgroundColor: "#edf3ea", borderRadius: 16, flex: 1, gap: 1, paddingHorizontal: 6, paddingVertical: 10 },
  statCount: { color: colors.text, fontFamily: serifFont, fontSize: 24, fontWeight: "700" },
  statLabel: { color: "#425347", fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  grow: { flex: 1 },
  muted: { color: "#425347", fontFamily: sansFont, fontSize: 13 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 22, fontWeight: "700", letterSpacing: -0.4 },
  edit: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 16 },
  editText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  section: { gap: 8 },
  sectionTitle: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", letterSpacing: -0.3, paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 20, paddingLeft: 14 },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 52, paddingRight: 14 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
  icon: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 8, height: 30, justifyContent: "center", width: 30 },
  iconDanger: { backgroundColor: colors.dangerSoft },
  rowText: { flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "500" },
  hint: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  version: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, textAlign: "center" },
});
