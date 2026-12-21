import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

/** A round icon button for the top of a tab screen. */
export function HeaderButton({ icon, label, onPress, disabled, primary }: {
  icon: SymbolViewProps["name"]; label: string; onPress: () => void; disabled?: boolean; primary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [styles.button, primary && styles.primaryButton, (pressed || disabled) && styles.dimmed]}>
    <SymbolView name={icon} tintColor={primary ? colors.onPrimary : colors.primary} size={20} weight="semibold" />
  </Pressable>;
}

/** The large title row at the top of each tab, with optional actions on the right and content below. */
export default function ScreenHeader({ title, subtitle, actions, children }: {
  title: string; subtitle?: string; actions?: ReactNode; children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
    <View style={styles.row}>
      <View style={styles.copy}>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
    {children}
  </View>;
}

const styles = StyleSheet.create({
  header: { backgroundColor: colors.background, gap: 12, paddingBottom: 10, paddingHorizontal: 20 },
  row: { alignItems: "flex-end", flexDirection: "row", gap: 12 },
  copy: { flex: 1, gap: 2 },
  subtitle: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 32, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 8, paddingBottom: 2 },
  button: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth,
    height: 40, justifyContent: "center", width: 40,
  },
  primaryButton: { backgroundColor: colors.primary, borderColor: colors.primary },
  dimmed: { opacity: 0.6 },
});
