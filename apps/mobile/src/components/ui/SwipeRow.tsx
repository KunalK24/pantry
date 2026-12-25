import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useRef, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";

import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

export type SwipeAction = {
  label: string;
  icon: SymbolViewProps["name"];
  tone?: "danger" | "primary";
  onPress: () => void;
};

const actionWidth = 76;

/**
 * A row that slides left to reveal action buttons, like Reminders or Mail. Tapping an action closes
 * the row first, so a stray swipe never changes anything by itself.
 */
export default function SwipeRow({ actions, disabled = false, style, children }: {
  actions: SwipeAction[];
  disabled?: boolean;
  /** Shape of the row, such as a card's radius and margin, so the actions sit inside it. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const ref = useRef<SwipeableMethods>(null);
  return <ReanimatedSwipeable
    ref={ref}
    enabled={!disabled && actions.length > 0}
    friction={1.6}
    overshootRight={false}
    rightThreshold={actionWidth / 2}
    containerStyle={[styles.container, style]}
    childrenContainerStyle={styles.content}
    renderRightActions={() => <View style={[styles.actions, { width: actionWidth * actions.length }]}>
      {actions.map((action) => <Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label}
        onPress={() => { ref.current?.close(); action.onPress(); }}
        style={({ pressed }) => [styles.action, action.tone === "primary" ? styles.primary : styles.danger, pressed && styles.pressed]}>
        <SymbolView name={action.icon} tintColor={colors.onPrimary} size={18} weight="semibold" />
        <Text style={styles.label}>{action.label}</Text>
      </Pressable>)}
    </View>}
  >
    {children}
  </ReanimatedSwipeable>;
}

const styles = StyleSheet.create({
  container: { overflow: "hidden" },
  // Solid, because the actions always sit behind the row: a row that fades while pressed would show them.
  content: { backgroundColor: colors.surface },
  actions: { flexDirection: "row" },
  action: { alignItems: "center", flex: 1, gap: 3, justifyContent: "center" },
  danger: { backgroundColor: colors.danger },
  primary: { backgroundColor: colors.primary },
  pressed: { opacity: 0.8 },
  label: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 12, fontWeight: "600" },
});
