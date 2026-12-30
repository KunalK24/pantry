import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormButton, formStyles } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { openLegalPage } from "@/privacy/legal-links";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const sent: { icon: SymbolViewProps["name"]; title: string; text: string }[] = [
  {
    icon: { ios: "camera", android: "photo_camera", web: "photo_camera" },
    title: "Text and photos",
    text: "Recipe text, and photos of recipes, food and receipts, go to Google Gemini.",
  },
  {
    icon: { ios: "link", android: "link", web: "link" },
    title: "Links",
    text: "YouTube links go to Google Gemini. Other links may go to Firecrawl, which reads the page, and the page’s contents to Google Gemini.",
  },
];

/** Asks before anything is sent to outside AI services, and lets Account review or withdraw that answer. */
export default function AiConsentSheet({ allowed = false, onAllow, onDecline, onClose }: {
  /** True when permission was already given, so the sheet offers to withdraw it. */
  allowed?: boolean;
  onAllow: () => void;
  /** Withdraws permission. Only offered while `allowed`. */
  onDecline?: () => void;
  onClose: () => void;
}) {
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <SafeAreaView edges={["bottom"]} style={styles.screen}>
      <SheetHeader tone="home" title="AI imports" foods={[]} left={{ label: allowed ? "Done" : "Cancel", onPress: onClose }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>{allowed ? "AI imports are allowed" : "Send imports to Google’s AI?"}</Text>
          <Text style={styles.body}>
            Pantry uses outside services to turn what you import into recipes and pantry items. Only what you choose to import is sent, not your email or account details.
          </Text>
        </View>
        <View style={styles.card}>
          {sent.map((item, index) => <View key={item.title} style={[styles.row, index > 0 && styles.divider]}>
            <View style={styles.icon}><SymbolView name={item.icon} size={17} tintColor={colors.primary} weight="semibold" /></View>
            <View style={formStyles.grow}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowText}>{item.text}</Text>
            </View>
          </View>)}
        </View>
        <Text style={styles.body}>Avoid photos of people or private information, and cover card numbers, names and addresses on receipts. You can change this in Account, or add everything by hand.</Text>
        <Pressable accessibilityRole="link" onPress={() => void openLegalPage("/privacy")} style={styles.link}>
          <Text style={styles.linkText}>Read the privacy policy</Text>
        </Pressable>
      </ScrollView>
      <View style={styles.footer}>
        {allowed
          ? <FormButton label="Stop allowing" variant="secondary" onPress={() => onDecline?.()} />
          : <>
            <FormButton label="Allow" onPress={onAllow} />
            <FormButton label="Don’t allow" variant="secondary" onPress={onClose} />
          </>}
      </View>
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 12, padding: 20, paddingBottom: 4, paddingTop: 16 },
  heading: { gap: 6 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 23, fontWeight: "700", letterSpacing: -0.4, lineHeight: 28 },
  body: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, paddingHorizontal: 14 },
  row: { flexDirection: "row", gap: 12, paddingVertical: 14 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  icon: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 10, height: 34, justifyContent: "center", width: 34 },
  rowTitle: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  rowText: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20, marginTop: 2 },
  link: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  linkText: { color: colors.primary, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  footer: { gap: 10, paddingHorizontal: 20, paddingVertical: 12 },
});
