import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { AppState, StyleSheet, Switch, Text, View } from "react-native";

import { canNotify, explainNotificationsOff, requestNotifications } from "@/reminders/notifications";
import { setReminderPreference, useReminderPreference } from "@/reminders/preference";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** The switch for use-by reminders in Account. It reads off when the phone's own settings block them. */
export default function ExpiryReminderRow({ userId }: { userId: string }) {
  const preference = useReminderPreference(userId);
  const [allowed, setAllowed] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const check = () => void canNotify().then(setAllowed, () => undefined);
    check();
    // Coming back from the Settings app may have changed the answer.
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") check(); });
    return () => subscription.remove();
  }, []);

  async function change(next: boolean) {
    if (!next) { setReminderPreference(userId, "off"); return; }
    setAsking(true);
    try {
      const granted = await requestNotifications();
      setAllowed(granted);
      if (granted) setReminderPreference(userId, "on");
      else explainNotificationsOff();
    } catch {
      explainNotificationsOff();
    } finally {
      setAsking(false);
    }
  }

  return <View style={styles.row}>
    <View style={styles.icon}>
      <SymbolView name={{ ios: "bell", android: "notifications", web: "notifications" }} tintColor={colors.primary} size={16} weight="semibold" />
    </View>
    <Text style={styles.text}>Use-by reminders</Text>
    <Switch accessibilityLabel="Use-by reminders" accessibilityHint="Reminds you the afternoon before food reaches its date." disabled={asking} style={styles.switch}
      onValueChange={(next) => void change(next)} trackColor={{ true: colors.primary }} value={preference === "on" && allowed} />
  </View>;
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center", borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: 12, minHeight: 52, paddingRight: 14,
  },
  icon: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 8, height: 30, justifyContent: "center", width: 30 },
  // React Native pins switches to the top of a row.
  switch: { alignSelf: "center" },
  text: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "500" },
});
