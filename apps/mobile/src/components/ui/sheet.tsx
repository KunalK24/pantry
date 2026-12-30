import type { FoodArtName } from "@pantry/shared/food-art";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FoodRow, Plank } from "@/components/Shelf";
import { colors, shelfTones, type ShelfTone } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const toneFoods: Record<ShelfTone, readonly FoodArtName[]> = {
  home: ["books", "jar"],
  today: ["pot", "milk"],
  friends: ["bread", "jar"],
  recipes: ["bowl", "basil"],
  pantry: ["beans", "tomatoCan"],
  planner: ["pot", "milk"],
  groceries: ["greens", "bread"],
};

type HeaderAction = { label: string; onPress: () => void; accessibilityLabel?: string; disabled?: boolean; busy?: boolean };

/** An outlined button that reads on any shelf colour. */
export function ShelfButton({ tone, label, onPress, accessibilityLabel, disabled }: HeaderAction & { tone: ShelfTone }) {
  const { isDark } = shelfTones[tone];
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled} hitSlop={6}
    onPress={onPress} style={({ pressed }) => [styles.button, isDark ? styles.quietOnDark : styles.quietOnLight, (pressed || disabled) && styles.dimmed]}>
    <Text maxFontSizeMultiplier={1.4} style={[styles.buttonText, { color: isDark ? colors.onPrimary : colors.primary }]}>{label}</Text>
  </Pressable>;
}

/** The title on its section's wall, with food standing on the plank. */
function Wall({ tone, foods, title, subtitle, titleSize, trailing }: {
  tone: ShelfTone; foods: readonly FoodArtName[]; title: string; subtitle?: string; titleSize: number; trailing?: ReactNode;
}) {
  const { text } = shelfTones[tone];
  return <View style={styles.titleRow}>
    <View style={styles.copy}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} numberOfLines={2} style={[styles.title, { color: text, fontSize: titleSize, lineHeight: titleSize * 1.15 }]}>{title}</Text>
      {subtitle ? <Text maxFontSizeMultiplier={1.5} numberOfLines={3} style={[styles.subtitle, { color: text }]}>{subtitle}</Text> : null}
    </View>
    {foods.length ? <FoodRow foods={foods} height={50} width={104} /> : null}
    {trailing}
  </View>;
}

function Disc({ tone }: { tone: ShelfTone }) {
  return <View style={[styles.disc, { backgroundColor: shelfTones[tone].disc }]} />;
}

/** The coloured shelf at the top of a full-page sheet or form: its actions, then its title. */
export function SheetHeader({ tone, title, subtitle, foods = toneFoods[tone], left, right, isFullScreen = false }: {
  tone: ShelfTone;
  title: string;
  subtitle?: string;
  /** Pass an empty list where food would be out of place. */
  foods?: readonly FoodArtName[];
  left?: HeaderAction;
  right?: HeaderAction;
  /** Leaves room for the status bar, for forms that are not in a page sheet. */
  isFullScreen?: boolean;
}) {
  const { wall, isDark } = shelfTones[tone];
  const primaryColor = isDark ? colors.text : colors.onPrimary;
  return <View>
    <SafeAreaView edges={isFullScreen ? ["top"] : []} style={[styles.wall, { backgroundColor: wall }]}>
      <Disc tone={tone} />
      <View style={[styles.actions, isFullScreen && styles.actionsFullScreen]}>
        {left ? <ShelfButton tone={tone} {...left} /> : <View />}
        {right ? <Pressable accessibilityRole="button" accessibilityLabel={right.accessibilityLabel}
          accessibilityState={{ disabled: right.disabled || right.busy, busy: right.busy }} disabled={right.disabled || right.busy} hitSlop={6} onPress={right.onPress}
          style={({ pressed }) => [styles.button, isDark ? styles.primaryOnDark : styles.primaryOnLight, (pressed || right.disabled) && styles.dimmed]}>
          {right.busy ? <ActivityIndicator color={primaryColor} size="small" /> : <Text maxFontSizeMultiplier={1.4} style={[styles.buttonText, { color: primaryColor }]}>{right.label}</Text>}
        </Pressable> : null}
      </View>
      <Wall tone={tone} foods={foods} title={title} subtitle={subtitle} titleSize={28} />
    </SafeAreaView>
    <Plank thickness={8} />
  </View>;
}

/** A smaller shelf for bottom sheets, menus and dialogs. Its container needs rounded corners and `overflow: "hidden"`. */
export function SheetTop({ tone, title, subtitle, trailing }: {
  tone: ShelfTone; title: string; subtitle?: string;
  /** A button in place of the food, so the title keeps its room. */
  trailing?: ReactNode;
}) {
  return <View>
    <View style={[styles.wall, styles.compactWall, { backgroundColor: shelfTones[tone].wall }]}>
      <Disc tone={tone} />
      <Wall tone={tone} foods={trailing ? [] : toneFoods[tone]} title={title} subtitle={subtitle} titleSize={23} trailing={trailing ? <View style={styles.trailing}>{trailing}</View> : null} />
    </View>
    <Plank thickness={8} />
  </View>;
}

export const sheetStyles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(20, 40, 31, 0.55)" },
  /** The rounded card a bottom sheet sits in. */
  bottomSheet: { backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
});

const styles = StyleSheet.create({
  wall: { overflow: "hidden", paddingHorizontal: 20 },
  compactWall: { paddingTop: 14 },
  disc: { borderRadius: 999, height: 280, position: "absolute", right: -60, top: "30%", width: 280 },
  actions: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 40, paddingTop: 14 },
  actionsFullScreen: { paddingTop: 4 },
  titleRow: { alignItems: "flex-end", flexDirection: "row", gap: 14, minHeight: 60 },
  copy: { flex: 1, gap: 4, paddingBottom: 12, paddingTop: 10 },
  title: { fontFamily: serifFont, fontWeight: "700", letterSpacing: -0.5 },
  subtitle: { fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  trailing: { alignSelf: "center" },
  button: { alignItems: "center", borderRadius: 19, justifyContent: "center", minHeight: 38, minWidth: 64, paddingHorizontal: 16 },
  buttonText: { fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  quietOnDark: { borderColor: "rgba(255, 244, 223, 0.7)", borderWidth: 1 },
  quietOnLight: { borderColor: "rgba(29, 68, 53, 0.55)", borderWidth: 1 },
  primaryOnDark: { backgroundColor: colors.mustard },
  primaryOnLight: { backgroundColor: colors.primary },
  dimmed: { opacity: 0.55 },
});
