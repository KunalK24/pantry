import { MAX_REPORT_DETAILS, reportReasons, type ReportReason } from "@pantry/shared/friends";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, postNoContent } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { Banner, FormButton, FormSection, formStyles, placeholderColor, SheetHeader } from "@/components/ui/form";
import { leaveFriendsScreen } from "@/navigation/back";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

/** Reports a shared recipe, or the friend themselves. */
export default function ReportScreen({ target, personName, session }: {
  target: { recipeId: string } | { friendId: string }; personName: string; session: Session;
}) {
  const { clearSession } = useAuth();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (sending) return;
    if (!reason) { setError("Choose what’s wrong first."); return; }
    setSending(true);
    setError(null);
    try {
      await postNoContent("/api/friends/reports", session.token, { ...target, reason, details });
      leaveFriendsScreen();
      Alert.alert("Report sent", `Thank you. We’ll look into it. To stop seeing ${personName}’s recipes, remove or block them from their page.`);
    } catch (caught) {
      setSending(false);
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(caught instanceof Error ? caught.message : "Unable to send this report.");
    }
  }

  return <SafeAreaView edges={["bottom"]} style={styles.screen}>
    <View style={styles.top}><SheetHeader title="Report" left={{ label: "Cancel", onPress: leaveFriendsScreen, disabled: sending }} /></View>
    <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>{"recipeId" in target ? "What’s wrong with this recipe?" : `What’s wrong with ${personName}?`}</Text>
      <Text style={styles.body}>{personName} won’t be told who reported it.</Text>
      <FormSection style={styles.reasons}>
        {reportReasons.map(({ value, label }, index) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: reason === value }} disabled={sending}
          onPress={() => { setReason(value); setError(null); }} style={[styles.reason, index > 0 && styles.divided]}>
          <Text style={styles.reasonText}>{label}</Text>
          <SymbolView name={reason === value ? { ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" } : { ios: "circle", android: "radio_button_unchecked", web: "radio_button_unchecked" }}
            size={22} tintColor={reason === value ? colors.primary : "#b9c0b8"} />
        </Pressable>)}
      </FormSection>
      <FormSection>
        <TextInput accessibilityLabel="Anything else we should know" editable={!sending} maxLength={MAX_REPORT_DETAILS} multiline onChangeText={setDetails}
          placeholder="Anything else we should know? (optional)" placeholderTextColor={placeholderColor} style={[formStyles.input, formStyles.multiline]} value={details} />
      </FormSection>
      {error ? <Banner>{error}</Banner> : null}
      <FormButton label="Send report" busy={sending} onPress={() => void send()} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  top: { paddingTop: 10 },
  content: { gap: 14, padding: 20 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 28, fontWeight: "700", letterSpacing: -0.7, lineHeight: 33 },
  body: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  reasons: { gap: 0, paddingVertical: 2 },
  reason: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 52 },
  divided: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  reasonText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
});
