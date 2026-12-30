import { readInviteToken } from "@pantry/shared/friends";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Session } from "@/auth/session";
import InviteScanner from "@/components/friends/InviteScanner";
import QrImage from "@/components/friends/QrImage";
import SegmentedControl from "@/components/SegmentedControl";
import { Banner, FormButton, FormInput } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { useInviteCode } from "@/friends/useInviteCode";
import { leaveFriendsScreen } from "@/navigation/back";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const CODE_SIZE = 232;

function MyCode({ session }: { session: Session }) {
  const { url, wasUsed, error, retry, replaceSent } = useInviteCode(session.token);
  const [shareFailed, setShareFailed] = useState(false);

  async function send() {
    if (!url) return;
    setShareFailed(false);
    try {
      const { action } = await Share.share({ message: "Let’s share recipes on Pantry. This link adds you as a friend:", url });
      if (action === Share.sharedAction) replaceSent();
    } catch {
      setShareFailed(true);
    }
  }

  if (error) {
    return <>
      <Banner>{error.message}</Banner>
      {error.needsName ? <FormButton label="Add your name" onPress={() => router.push("/edit-profile")} />
        : <FormButton label="Try again" variant="secondary" onPress={retry} />}
    </>;
  }
  return <>
    {wasUsed ? <Banner tone="info">You have a new friend. This is a fresh code for the next person.</Banner> : null}
    <View style={styles.card}>
      <View style={styles.code}>
        {url ? <QrImage text={url} maxWidth={CODE_SIZE} label="QR code for your friend to scan" /> : <ActivityIndicator accessibilityLabel="Making your code" color={colors.onPrimary} />}
      </View>
      <Text style={styles.title}>Have your friend scan this</Text>
    </View>
    <Text style={styles.body}>It adds one person and expires in 7 days. You’ll each see only the recipes the other chooses to share.</Text>
    {shareFailed ? <Banner>Your iPhone couldn’t open the share menu. Try again.</Banner> : null}
    <FormButton label="Send a link instead" disabled={!url} onPress={() => void send()} />
    <Text style={styles.note}>If they don’t have a Pantry account yet, the link shows them how to ask for one.</Text>
  </>;
}

function ScanOrPaste() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function open(token: string) {
    router.replace({ pathname: "/friends/invite", params: { token } });
  }

  function openPasted() {
    const token = readInviteToken(text);
    if (token) open(token);
    else setError(text.trim() ? "That isn’t a full Pantry invite link. Copy the whole link and try again." : "Paste the link your friend sent you.");
  }

  return <>
    <InviteScanner onFound={open} />
    <Text style={styles.label}>Got a link instead?</Text>
    <FormInput accessibilityLabel="Your friend’s invite link" autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing"
      onChangeText={(value) => { setText(value); setError(null); }} onSubmitEditing={openPasted} placeholder="Paste an invite link"
      returnKeyType="go" spellCheck={false} value={text} />
    {error ? <Banner>{error}</Banner> : null}
    <FormButton label="Continue" onPress={openPasted} />
    <Text style={styles.note}>You’ll see who it’s from before you add them.</Text>
  </>;
}

export default function AddFriendScreen({ session }: { session: Session }) {
  const [tab, setTab] = useState<"code" | "scan">("code");
  const insets = useSafeAreaInsets();

  return <View style={styles.screen}>
    <SheetHeader tone="home" title="Add a friend" left={{ label: "Close", onPress: leaveFriendsScreen }} />
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]} keyboardShouldPersistTaps="handled">
      <SegmentedControl tone="home" options={[{ value: "code", label: "My code" }, { value: "scan", label: "Scan or paste" }]} value={tab} onChange={setTab} />
      {tab === "code" ? <MyCode session={session} /> : <ScanOrPaste />}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 14, padding: 20 },
  card: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 24, gap: 14, padding: 22 },
  code: { alignItems: "center", height: CODE_SIZE, justifyContent: "center" },
  title: { color: colors.onPrimary, fontFamily: serifFont, fontSize: 21, fontWeight: "700", letterSpacing: -0.4, textAlign: "center" },
  body: { color: "#425347", fontFamily: sansFont, fontSize: 16, lineHeight: 23 },
  label: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", letterSpacing: -0.3, marginTop: 6 },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
