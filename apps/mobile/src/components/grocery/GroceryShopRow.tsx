import { SymbolView } from "expo-symbols";
import { useCallback, useMemo, useState } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";

import type { GroceryItem } from "@pantry/shared/grocery";
import { sansFont } from "@/theme/typography";

export default function GroceryShopRow({ item, quantity, unit, warning, sourceLabel, pantryAmounts, pantryCheck, disabled, toggleDisabled, onToggle, onEdit, onDelete }: {
  item: GroceryItem;
  quantity: string;
  unit: string;
  warning?: string;
  sourceLabel?: string;
  pantryAmounts?: string[];
  pantryCheck?: string;
  disabled: boolean;
  toggleDisabled: boolean;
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
    onPanResponderMove: (_, gesture) => offset.setValue(Math.max(-96, Math.min(0, gesture.dx))),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx < -70 || gesture.vx < -0.65) {
        Animated.timing(offset, { toValue: -96, duration: 140, useNativeDriver: true }).start(({ finished }) => {
          if (finished) void onDelete().then((saved) => { if (!saved) reset(); });
        });
      } else reset();
    },
    onPanResponderTerminate: reset,
    onPanResponderTerminationRequest: () => false,
  }), [offset, onDelete, reset, shouldSwipe]);

  return <View style={styles.swipeFrame}>
    <View style={styles.deleteHint}>
      <SymbolView name={{ ios: "trash", android: "delete", web: "delete" }} tintColor="#ffffff" size={23} />
      <Text style={styles.deleteHintText}>Delete</Text>
    </View>
    <Animated.View {...responder.panHandlers} style={[styles.row, { transform: [{ translateX: offset }] }]}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={item.name}
        accessibilityState={{ checked: item.checked, disabled: toggleDisabled }} disabled={toggleDisabled} onPress={onToggle} style={styles.checkboxTarget}>
        <View style={[styles.checkbox, item.checked && styles.checkboxChecked]}>
          {item.checked ? <Text style={styles.checkmark}>✓</Text> : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}. Swipe left to delete.`}
        accessibilityActions={[{ name: "delete", label: `Delete ${item.name}` }]}
        onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === "delete" && !disabled) void onDelete(); }}
        disabled={disabled} onPress={onEdit} style={styles.itemCopy}>
        <View style={styles.strikeTextBlock}>
          <Text style={[styles.itemName, item.checked && styles.checked, item.checked && styles.struck]}>{item.name}</Text>
          <Text style={[styles.quantity, item.checked && styles.checked]}>{[quantity, unit].filter(Boolean).join(" ") || "No quantity"}</Text>
          {pantryCheck ? <Text style={styles.pantryCheck}>You have {pantryCheck}. Enough?</Text> : pantryAmounts?.length ? <Text style={styles.pantryAmount}>In pantry: {pantryAmounts.join(" · ")}</Text> : null}
          {sourceLabel ? <Text style={[styles.source, item.checked && styles.checked]} numberOfLines={1}>{sourceLabel}</Text> : null}
        </View>
        {warning && !pantryCheck ? <Text style={[styles.warning, item.checked && styles.checked]}>{warning}</Text> : null}
      </Pressable>
      {pantryCheck ? <Pressable accessibilityRole="button" accessibilityLabel={`I have enough ${item.name}`}
        disabled={disabled} onPress={() => { void onDelete(); }} style={styles.enoughButton}>
        <Text style={styles.enoughText}>Have it</Text>
      </Pressable> : null}
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  swipeFrame: { borderRadius: 10, marginBottom: 8, overflow: "hidden" },
  deleteHint: { alignItems: "center", backgroundColor: "#a12f2f", bottom: 0, justifyContent: "center", position: "absolute", right: 0, top: 0, width: 96 },
  deleteHintText: { color: "#ffffff", fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  row: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 10, borderWidth: 1, flexDirection: "row", minHeight: 66, paddingHorizontal: 8, paddingVertical: 8 },
  checkboxTarget: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  checkbox: { alignItems: "center", borderColor: "#35644f", borderRadius: 5, borderWidth: 2, height: 23, justifyContent: "center", width: 23 },
  checkboxChecked: { backgroundColor: "#35644f" },
  checkmark: { color: "#ffffff", fontFamily: sansFont, fontSize: 16, fontWeight: "700", lineHeight: 19 },
  itemCopy: { flex: 1, gap: 2, minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  strikeTextBlock: { alignSelf: "flex-start", maxWidth: "100%" },
  itemName: { color: "#263d2d", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  quantity: { color: "#526354", fontFamily: sansFont, fontSize: 14 },
  source: { color: "#526354", fontFamily: sansFont, fontSize: 12 },
  pantryAmount: { color: "#35644f", fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  pantryCheck: { color: "#946326", fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  enoughButton: { alignItems: "center", borderColor: "#aebfb0", borderRadius: 10, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  enoughText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  checked: { color: "#89978c" },
  struck: { textDecorationLine: "line-through" },
  warning: { color: "#946326", fontFamily: sansFont, fontSize: 12, fontWeight: "600" },
});
