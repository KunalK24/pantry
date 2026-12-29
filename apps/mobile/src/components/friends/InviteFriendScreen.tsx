import { isFriendInviteLink } from "@pantry/shared/friends";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { FoodRow, Plank } from "@/components/Shelf";
import { Banner, FormButton, SheetHeader } from "@/components/ui/form";
import { leaveFriendsScreen } from "@/navigation/back";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

export default function InviteFriendScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; needsName: boolean } | null>(null);
  // Every link is a new invite, so one is made only when it is needed and then kept.
  const link = useRef<string | null>(null);

  async function send() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      link.current ??= (await postJson("/api/friends/invites", {}, isFriendInviteLink, session.token)).url;
    } catch (caught) {
      setBusy(false);
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError({
        message: caught instanceof Error ? caught.message : "Unable to make a link. Try again.",
        needsName: caught instanceof ApiError && caught.status === 409,
      });
      return;
    }
    setBusy(false);
    await Share.share({ message: "Let’s share recipes on Pantry. This link adds you as a friend:", url: link.current })
      .catch(() => setError({ message: "Your iPhone couldn’t open the share menu. Try again.", needsName: false }));
  }

  return <SafeAreaView edges={["bottom"]} style={styles.screen}>
    <View style={styles.top}><SheetHeader title="Invite a friend" left={{ label: "Close", onPress: leaveFriendsScreen }} /></View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.shelf}>
        <View style={styles.wall}><FoodRow foods={["bowl", "bread", "basil"]} height={84} width={240} /></View>
        <Plank />
      </View>
      <Text style={styles.title}>Cook from each other’s recipes</Text>
      <Text style={styles.body}>This link adds one person and expires in 7 days. You’ll each see only the recipes the other chooses to share.</Text>
      {error ? <Banner>{error.message}</Banner> : null}
      {error?.needsName ? <FormButton label="Add your name" onPress={() => router.push("/edit-profile")} />
        : <FormButton label="Send link" busy={busy} onPress={() => void send()} />}
      <Text style={styles.note}>If they don’t have a Pantry account yet, the link shows them how to ask for one.</Text>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  top: { paddingTop: 10 },
  content: { gap: 14, padding: 20 },
  shelf: { borderRadius: 24, overflow: "hidden" },
  wall: { alignItems: "center", backgroundColor: colors.sage, paddingTop: 28 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 28, fontWeight: "700", letterSpacing: -0.7, lineHeight: 33, marginTop: 6 },
  body: { color: "#425347", fontFamily: sansFont, fontSize: 16, lineHeight: 24 },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
