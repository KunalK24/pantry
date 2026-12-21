import { SymbolView } from "expo-symbols";
import { useCallback, useMemo, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";

import type { GroceryItem } from "@pantry/shared/grocery";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** One checklist line: tick the circle, tap the text to edit, swipe left to delete. */
export default function GroceryShopRow({ item, amount, note, pantryCheck, warning, disabled, toggleDisabled, first, onToggle, onEdit, onDelete }: {
  item: GroceryItem;
  amount: string;
  /** A short second line, such as where the item came from or what the pantry holds. */
  note?: string;
  pantryCheck?: string;
  warning?: string;
  disabled: boolean;
  toggleDisabled: boolean;
  /** The first row in its card has no divider above it. */
  first: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => Promise<boolean>;
}) {
  const [offset] = useState(() => new Animated.Value(0));
  const reset = useCallback(() => Animated.spring(offset, { toValue: 0, useNativeDriver: true }).start(), [offset]);
  const shouldSwipe = useCallback((dx: number, dy: number) =>
    !disabled && dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.5, [disabled]);
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => shouldSwipe(gesture.dx, gesture.dy),
    onMoveShouldSetPanResponderCapture: (_, gesture) => shouldSwipe(gesture.dx, gesture.dy),
    onPanResponderMove: (_, gesture) => offset.setValue(Math.max(-88, Math.min(0, gesture.dx))),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx < -64 || gesture.vx < -0.65) {
        Animated.timing(offset, { toValue: -88, duration: 140, useNativeDriver: true }).start(({ finished }) => {
          if (finished) void onDelete().then((saved) => { if (!saved) reset(); });
        });
      } else reset();
    },
    onPanResponderTerminate: reset,
    onPanResponderTerminationRequest: () => false,
  }), [offset, onDelete, reset, shouldSwipe]);
  const checked = item.checked;

  return <View style={[styles.frame, !first && styles.divider]}>
    <View style={styles.deleteHint}>
      <SymbolView name={{ ios: "trash", android: "delete", web: "delete" }} tintColor={colors.onPrimary} size={20} />
    </View>
    <Animated.View {...responder.panHandlers} style={[styles.row, { transform: [{ translateX: offset }] }]}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={[item.name, amount].filter(Boolean).join(", ")}
        accessibilityState={{ checked, disabled: toggleDisabled }} disabled={toggleDisabled} hitSlop={4} onPress={onToggle} style={styles.checkTarget}>
        <View style={[styles.check, checked && styles.checkOn]}>
          {checked ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} tintColor={colors.onPrimary} size={11} weight="heavy" /> : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} accessibilityHint="Swipe left to delete."
        accessibilityActions={[{ name: "delete", label: `Delete ${item.name}` }]}
        onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === "delete" && !disabled) void onDelete(); }}
        disabled={disabled} onPress={onEdit} style={({ pressed }) => [styles.copy, pressed && styles.pressed]}>
        <View style={styles.titleLine}>
          <Text numberOfLines={2} style={[styles.name, checked && styles.done]}>{item.name}</Text>
          {amount ? <Text style={[styles.amount, checked && styles.doneMuted]}>{amount}</Text> : null}
        </View>
        {pantryCheck ? <Text style={styles.pantryCheck}>You have {pantryCheck}. Enough?</Text>
          : note ? <Text numberOfLines={1} style={[styles.note, checked && styles.doneMuted]}>{note}</Text> : null}
        {warning && !pantryCheck && !checked ? <Text style={styles.warning}>{warning}</Text> : null}
      </Pressable>
      {pantryCheck ? <Pressable accessibilityRole="button" accessibilityLabel={`I have enough ${item.name}`}
        disabled={disabled} onPress={() => { void onDelete(); }} style={styles.haveIt}>
        <Text style={styles.haveItText}>Have it</Text>
      </Pressable> : null}
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  frame: { overflow: "hidden" },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  deleteHint: { alignItems: "center", backgroundColor: colors.danger, bottom: 0, justifyContent: "center", position: "absolute", right: 0, top: 0, width: 88 },
  row: { alignItems: "center", backgroundColor: colors.surface, flexDirection: "row", gap: 2, minHeight: 46, paddingLeft: 4, paddingRight: 14 },
  // A 20pt circle inside a 44pt-wide tap target keeps the tick easy to hit without outweighing the text.
  checkTarget: { alignItems: "center", alignSelf: "stretch", justifyContent: "center", width: 44 },
  check: { alignItems: "center", borderColor: colors.primary, borderRadius: 10, borderWidth: 1.5, height: 20, justifyContent: "center", width: 20 },
  checkOn: { backgroundColor: colors.primary },
  copy: { flex: 1, gap: 1, justifyContent: "center", minHeight: 46, paddingVertical: 10 },
  pressed: { opacity: 0.6 },
  titleLine: { alignItems: "baseline", flexDirection: "row", gap: 10 },
  name: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, lineHeight: 21 },
  amount: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, fontVariant: ["tabular-nums"] },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  pantryCheck: { color: colors.warning, fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  warning: { color: colors.warning, fontFamily: sansFont, fontSize: 12 },
  done: { color: colors.textMuted, textDecorationLine: "line-through" },
  doneMuted: { color: colors.textMuted },
  haveIt: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 14, justifyContent: "center", marginLeft: 8, minHeight: 28, paddingHorizontal: 11 },
  haveItText: { color: colors.primary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
});
