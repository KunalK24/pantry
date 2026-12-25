import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

/** A pill used in filter sheets, and with a close icon for the filters that are on. */
export function FilterChip({ label, selected, onPress, icon }: { label: string; selected: boolean; onPress: () => void; icon?: "heart" | "close" }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={icon === "close" ? `Remove filter ${label}` : undefined}
    accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
    {icon === "heart" ? <SymbolView name={{ ios: selected ? "heart.fill" : "heart", android: "favorite", web: "favorite" }} tintColor={selected ? colors.onPrimary : colors.accent} size={14} /> : null}
    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    {icon === "close" ? <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} tintColor={selected ? colors.onPrimary : colors.primary} size={11} weight="bold" /> : null}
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
export function FilterSheet({ visible, title = "Filters", resetLabel = "Reset", applyLabel, applyDisabled = false, onApply, onReset, onClose, children }: {
  visible: boolean;
  title?: string;
  resetLabel?: string;
  applyDisabled?: boolean;
  applyLabel: string;
  onApply: () => void;
  onReset: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <Pressable accessibilityLabel={`Close ${title.toLowerCase()}`} onPress={onClose} style={styles.backdrop} />
    <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.grabber} />
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Pressable accessibilityRole="button" onPress={onReset} hitSlop={8}><Text style={styles.reset}>{resetLabel}</Text></Pressable>
      </View>
      {children}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: applyDisabled }} disabled={applyDisabled} onPress={onApply}
        style={[styles.apply, applyDisabled && styles.applyDisabled]}>
        <Text style={styles.applyText}>{applyLabel}</Text>
      </Pressable>
    </View>
  </Modal>;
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
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  chipTextSelected: { color: colors.onPrimary },
  button: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 22, borderWidth: 1,
    flexDirection: "row", gap: 4, height: 44, justifyContent: "center", minWidth: 44, paddingHorizontal: 10,
  },
  buttonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  count: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  backdrop: { backgroundColor: "rgba(25, 39, 30, 0.35)", flex: 1 },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: 12, paddingHorizontal: 20, paddingTop: 8 },
  grabber: { alignSelf: "center", backgroundColor: colors.border, borderRadius: 3, height: 5, marginBottom: 4, width: 40 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 26, letterSpacing: -0.6, fontWeight: "700" },
  reset: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  applyDisabled: { opacity: 0.5 },
  label: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "700", marginTop: 4 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  apply: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 25, justifyContent: "center", marginTop: 8, minHeight: 50 },
  applyText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
});
