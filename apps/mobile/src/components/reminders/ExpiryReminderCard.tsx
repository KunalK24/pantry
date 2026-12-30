import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { explainNotificationsOff, requestNotifications } from "@/reminders/notifications";
import { setReminderPreference, useReminderPreference } from "@/reminders/preference";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

/** Offers use-by reminders once. After an answer it stays away, and Account has the switch. */
export default function ExpiryReminderCard({ userId }: { userId: string }) {
  const preference = useReminderPreference(userId);
  const [asking, setAsking] = useState(false);
  if (preference !== null) return null;

  async function turnOn() {
    setAsking(true);
    try {
      const allowed = await requestNotifications();
      setReminderPreference(userId, allowed ? "on" : "off");
      if (!allowed) explainNotificationsOff();
    } catch {
      setAsking(false);
    }
  }

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>Use food in time</Text>
    <Text style={styles.body}>Get a reminder the afternoon before something in your pantry reaches its date.</Text>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={asking} onPress={() => void turnOn()} style={({ pressed }) => [styles.button, (pressed || asking) && styles.pressed]}>
        <Text style={styles.buttonText}>Remind me</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={asking} hitSlop={8} onPress={() => setReminderPreference(userId, "off")} style={({ pressed }) => pressed && styles.pressed}>
        <Text style={styles.link}>No thanks</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.mustardSoft, borderRadius: 24, gap: 6, padding: 18 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 21, fontWeight: "700", letterSpacing: -0.4 },
  body: { color: colors.text, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  actions: { alignItems: "center", flexDirection: "row", gap: 20, marginTop: 8 },
  button: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 22, justifyContent: "center", minHeight: 44, paddingHorizontal: 20 },
  buttonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  link: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  pressed: { opacity: 0.6 },
});
