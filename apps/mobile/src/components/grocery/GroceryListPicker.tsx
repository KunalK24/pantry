import type { GroceryListSummary } from "@pantry/shared/grocery";
import { SymbolView } from "expo-symbols";
import { useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { colors, toneAccents } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

const ROW_HEIGHT = 44;
const MENU_WIDTH = 260;

/** The list name as a pill that drops down a scrolling menu of lists, anchored beneath it. */
export default function GroceryListPicker({ lists, currentId, currentName, disabled, onOpen, onCreate }: {
  lists: GroceryListSummary[];
  currentId: string;
  currentName: string;
  disabled: boolean;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const { height, width } = useWindowDimensions();

  function open() {
    trigger.current?.measureInWindow((x, y, _w, h) => setAnchor({ x, y: y + h + 6 }));
  }

  function choose(action: () => void) {
    setAnchor(null);
    action();
  }

  // Leave room for the "New list" row and the floating tab bar.
  const maxListHeight = anchor ? Math.max(ROW_HEIGHT * 3, Math.min(ROW_HEIGHT * 7.5, height - anchor.y - ROW_HEIGHT - 140)) : 0;

  return <>
    <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={`List: ${currentName}`} accessibilityHint="Switch lists or start a new one"
      accessibilityState={{ expanded: anchor !== null, disabled }} disabled={disabled} onPress={open}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
      <SymbolView name={{ ios: "list.bullet", android: "list", web: "list" }} tintColor={colors.primary} size={14} weight="semibold" />
      <Text numberOfLines={1} style={styles.pillText}>{currentName}</Text>
      <SymbolView name={{ ios: anchor ? "chevron.up" : "chevron.down", android: anchor ? "expand_less" : "expand_more", web: anchor ? "expand_less" : "expand_more" }}
        tintColor={colors.primary} size={11} weight="bold" />
    </Pressable>
    <Modal visible={anchor !== null} transparent animationType="fade" onRequestClose={() => setAnchor(null)}>
      <Pressable accessibilityLabel="Close list menu" style={StyleSheet.absoluteFill} onPress={() => setAnchor(null)} />
      {anchor ? <View style={[styles.menu, { left: Math.min(anchor.x, width - MENU_WIDTH - 16), top: anchor.y }]}>
        <ScrollView style={{ maxHeight: maxListHeight }} bounces={lists.length > 7}>
          {lists.map((entry, index) => {
            const current = entry.id === currentId;
            return <Pressable key={entry.id} accessibilityRole="menuitem" accessibilityState={{ selected: current }}
              onPress={() => choose(() => { if (!current) onOpen(entry.id); })}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, current && styles.currentRow, pressed && styles.rowPressed]}>
              <Text numberOfLines={1} style={[styles.rowText, current && styles.current]}>{entry.name}</Text>
              {current || entry.itemCount === 0 ? null : <Text style={styles.count}>{entry.itemCount}</Text>}
              {current ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} tintColor={colors.primary} size={14} weight="semibold" /> : null}
            </Pressable>;
          })}
        </ScrollView>
        <Pressable accessibilityRole="menuitem" accessibilityLabel="New list" onPress={() => choose(onCreate)}
          style={({ pressed }) => [styles.row, styles.newRow, pressed && styles.rowPressed]}>
          <SymbolView name={{ ios: "plus", android: "add", web: "add" }} tintColor={colors.primary} size={14} weight="semibold" />
          <Text style={[styles.rowText, styles.current]}>New list</Text>
        </Pressable>
      </View> : null}
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  pill: {
    alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.primarySoft, borderRadius: 18, flexDirection: "row", gap: 6,
    maxWidth: "100%", minHeight: 36, paddingHorizontal: 14,
  },
  pillText: { color: colors.primary, flexShrink: 1, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.6 },
  menu: {
    backgroundColor: colors.surface, borderColor: colors.sage, borderRadius: 20, borderWidth: 1, overflow: "hidden", position: "absolute", width: MENU_WIDTH,
    boxShadow: "0 8px 28px rgba(27, 43, 32, 0.28)",
  },
  row: { alignItems: "center", flexDirection: "row", gap: 10, height: ROW_HEIGHT, paddingHorizontal: 14 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  newRow: { backgroundColor: colors.primarySoft },
  currentRow: { backgroundColor: toneAccents.groceries.soft },
  rowPressed: { backgroundColor: colors.surfaceMuted },
  rowText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 15 },
  current: { color: colors.primary, fontWeight: "700" },
  count: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, fontVariant: ["tabular-nums"] },
});
