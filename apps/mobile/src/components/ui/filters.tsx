import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import BottomSheet from "@/components/ui/BottomSheet";
import { FormButton } from "@/components/ui/form";
import { SheetTop } from "@/components/ui/sheet";
import { colors, toneAccents, type ShelfTone } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** A pill used in filter sheets, and with a close icon for the filters that are on. */
export function FilterChip({ label, selected, onPress, icon, tone = "home" }: {
  label: string; selected: boolean; onPress: () => void; icon?: "heart" | "close"; tone?: ShelfTone;
}) {
  const { fill, onFill } = toneAccents[tone];
  return <Pressable accessibilityRole="button" accessibilityLabel={icon === "close" ? `Remove filter ${label}` : label}
    accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && { backgroundColor: fill, borderColor: fill }]}>
    {icon === "heart" ? <SymbolView name={{ ios: selected ? "heart.fill" : "heart", android: "favorite", web: "favorite" }} tintColor={selected ? onFill : colors.accent} size={14} /> : null}
    <Text style={[styles.chipText, selected && { color: onFill }]}>{label}</Text>
    {icon === "close" ? <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} tintColor={selected ? onFill : colors.primary} size={11} weight="bold" /> : null}
  </Pressable>;
}

/** The square button beside a search field. It fills in and shows a count while filters are on. */
export function FilterButton({ activeCount, onPress }: { activeCount: number; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={activeCount ? `Filters, ${activeCount} on` : "Filters"}
    onPress={onPress} style={[styles.button, activeCount > 0 && styles.buttonActive]}>
    <SymbolView name={{ ios: "line.3.horizontal.decrease", android: "filter_list", web: "filter_list" }}
      tintColor={activeCount ? colors.onPrimary : colors.primary} size={18} weight="semibold" />
    {activeCount ? <Text style={styles.count}>{activeCount}</Text> : null}
  </Pressable>;
}

/** A bottom sheet of choices that only apply when the person taps the apply button. Titled "Filters" unless told otherwise. */
export function FilterSheet({ visible, tone, title = "Filters", resetLabel = "Reset", applyLabel, applyDisabled = false, avoidKeyboard = false, onApply, onReset, onClose, children }: {
  visible: boolean;
  tone: ShelfTone;
  title?: string;
  resetLabel?: string;
  applyDisabled?: boolean;
  /** For sheets with a text field. The choices scroll when there is not enough room above the keyboard. */
  avoidKeyboard?: boolean;
  applyLabel: string;
  onApply: () => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;
  // The parent hears about it once the sheet is gone, so the choices do not change while it slides away.
  return <BottomSheet avoidKeyboard={avoidKeyboard} closeLabel={`Close ${title.toLowerCase()}`} onClosed={(action) => (action ?? onClose)()}>{(close) => <>
    <SheetTop tone={tone} title={title} />
    <View style={[styles.body, avoidKeyboard && styles.shrink, { paddingBottom: insets.bottom + 12 }]}>
      {avoidKeyboard ? <ScrollView alwaysBounceVertical={false} contentContainerStyle={styles.choices} keyboardShouldPersistTaps="handled" style={styles.shrink}>{children}</ScrollView> : children}
      <View style={styles.actions}>
        <View style={styles.grow}><FormButton label={resetLabel} variant="secondary" onPress={onReset} /></View>
        <View style={styles.growMore}><FormButton label={applyLabel} disabled={applyDisabled} onPress={() => close(onApply)} /></View>
      </View>
    </View>
  </>}</BottomSheet>;
}

export function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return <>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.wrap}>{children}</View>
  </>;
}

/** The row of filters that are on, shown under the search field. */
export function ActiveFilters({ children }: { children: ReactNode }) {
  return <View style={styles.wrap}>{children}</View>;
}

export const filterStyles = StyleSheet.create({
  searchRow: { alignItems: "center", flexDirection: "row", gap: 8 },
});

const styles = StyleSheet.create({
  chip: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 18, borderWidth: 1,
    flexDirection: "row", gap: 6, minHeight: 34, paddingHorizontal: 12,
  },
  chipText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  button: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 22, borderWidth: 1,
    flexDirection: "row", gap: 4, height: 44, justifyContent: "center", minWidth: 44, paddingHorizontal: 10,
  },
  buttonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  count: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  body: { gap: 12, paddingHorizontal: 20, paddingTop: 16 },
  choices: { gap: 12 },
  shrink: { flexShrink: 1 },
  label: { color: colors.label, fontFamily: sansFont, fontSize: 14, fontWeight: "700", marginTop: 4 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  grow: { flex: 1 },
  growMore: { flex: 2 },
});
