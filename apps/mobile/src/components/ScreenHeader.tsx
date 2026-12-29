import type { FoodArtName } from "@pantry/shared/food-art";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { createContext, use, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FoodRow, Plank } from "@/components/Shelf";
import { colors, shelfTones, type ShelfTone } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const ToneContext = createContext<ShelfTone>("home");

/** A round icon button for the top of a tab screen. It reads on every shelf colour. */
export function HeaderButton({ icon, label, onPress, disabled, primary, hasDot }: {
  icon: SymbolViewProps["name"]; label: string; onPress: () => void; disabled?: boolean; primary?: boolean;
  /** Marks something new. Say so in the label too. */
  hasDot?: boolean;
}) {
  // Mustard stands out on the dark shelves; the light ones need green.
  const { isDark } = shelfTones[use(ToneContext)];
  const filled = primary && !isDark;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={4} onPress={onPress}
    style={({ pressed }) => [styles.button, primary && (isDark ? styles.mustardButton : styles.greenButton), (pressed || disabled) && styles.dimmed]}>
    <SymbolView name={icon} tintColor={filled ? colors.onPrimary : colors.primary} size={20} weight="semibold" />
    {hasDot ? <View style={styles.dot} /> : null}
  </Pressable>;
}

/** The shelf at the top of each tab: its title and actions, with food standing on the plank. Children sit below the plank. */
export default function ScreenHeader({ tone, foods, title, subtitle, actions, onBack, children }: {
  tone: ShelfTone; foods: readonly FoodArtName[]; title: string; subtitle?: string; actions?: ReactNode; onBack?: () => void; children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { wall, disc, text } = shelfTones[tone];
  return <View>
    <View style={[styles.wall, { backgroundColor: wall, paddingTop: insets.top + 4 }]}>
      <View style={[styles.disc, { backgroundColor: disc, height: width * 0.8, width: width * 0.8 }]} />
      {subtitle || actions || onBack ? <View style={styles.topRow}>
        {onBack ? <HeaderButton icon={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} label="Back" onPress={onBack} /> : null}
        {subtitle ? <Text style={[styles.subtitle, { color: text }]}>{subtitle}</Text> : null}
        {actions ? <ToneContext value={tone}><View style={styles.actions}>{actions}</View></ToneContext> : null}
      </View> : null}
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={[styles.title, { color: text }]}>{title}</Text>
        <FoodRow foods={foods} height={62} width={width * 0.38} settle />
      </View>
    </View>
    <Plank />
    {children ? <View style={styles.below}>{children}</View> : null}
  </View>;
}

const styles = StyleSheet.create({
  wall: { overflow: "hidden", paddingHorizontal: 20 },
  disc: { borderRadius: 999, position: "absolute", right: -40, top: "38%" },
  topRow: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 44 },
  subtitle: { flex: 1, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  actions: { flexDirection: "row", gap: 8, marginLeft: "auto" },
  titleRow: { alignItems: "flex-end", flexDirection: "row", gap: 12, minHeight: 68 },
  title: { flex: 1, fontFamily: serifFont, fontSize: 38, fontWeight: "700", letterSpacing: -1, paddingBottom: 10 },
  below: { gap: 12, paddingHorizontal: 20, paddingTop: 14 },
  button: { alignItems: "center", backgroundColor: "#fff4df", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  mustardButton: { backgroundColor: colors.mustard },
  greenButton: { backgroundColor: colors.primary },
  dot: { backgroundColor: colors.mustard, borderColor: "#fff4df", borderRadius: 7, borderWidth: 2, height: 14, position: "absolute", right: -1, top: -1, width: 14 },
  dimmed: { opacity: 0.6 },
});
