import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

const BAR_HEIGHT = 64;

type Tab = { name: string; label: string; icon: SymbolViewProps["name"]; activeIcon: SymbolViewProps["name"] };

export const tabs: Tab[] = [
  { name: "home", label: "Home", icon: { ios: "house", android: "home", web: "home" }, activeIcon: { ios: "house.fill", android: "home", web: "home" } },
  { name: "recipes", label: "Recipes", icon: { ios: "book", android: "menu_book", web: "menu_book" }, activeIcon: { ios: "book.fill", android: "menu_book", web: "menu_book" } },
  { name: "pantry", label: "Pantry", icon: { ios: "basket", android: "kitchen", web: "kitchen" }, activeIcon: { ios: "basket.fill", android: "kitchen", web: "kitchen" } },
  { name: "meal-planner", label: "Planner", icon: { ios: "calendar", android: "calendar_month", web: "calendar_month" }, activeIcon: { ios: "calendar", android: "calendar_month", web: "calendar_month" } },
  { name: "grocery-list", label: "Groceries", icon: { ios: "cart", android: "shopping_cart", web: "shopping_cart" }, activeIcon: { ios: "cart.fill", android: "shopping_cart", web: "shopping_cart" } },
];

function barBottom(insetBottom: number) {
  return Math.max(insetBottom - 8, 12);
}

/** Space a scrolling screen leaves at its end so the floating bar never covers its last row. */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + barBottom(insets.bottom) + 16;
}

/** Distance from the screen's bottom edge to just above the floating bar, for bars pinned above it. */
export function useTabBarTop() {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + barBottom(insets.bottom) + 8;
}

export default function FloatingTabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboardOpen) return null;
  const focusedName = state.routes[state.index]?.name;

  return <View pointerEvents="box-none" style={[styles.wrap, { bottom: barBottom(insets.bottom) }]}>
    <View accessibilityRole="tablist" style={styles.bar}>
      {tabs.map((tab, index) => {
        const route = state.routes.find(({ name }) => name === tab.name);
        if (!route) return null;
        const focused = focusedName === tab.name;
        function onPress() {
          if (!route) return;
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }
        return <Pressable key={tab.name} accessibilityRole="tab" accessibilityLabel={`${tab.label}, tab, ${index + 1} of ${tabs.length}`}
          accessibilityState={{ selected: focused }} onPress={onPress} style={styles.item}>
          <View style={[styles.pill, focused && styles.pillActive]}>
            <SymbolView name={focused ? tab.activeIcon : tab.icon} tintColor={focused ? colors.primary : colors.textMuted} size={22} />
          </View>
          <Text numberOfLines={1} style={[styles.label, focused && styles.labelActive]}>{tab.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { left: 16, position: "absolute", right: 16 },
  bar: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 32, borderWidth: StyleSheet.hairlineWidth,
    elevation: 8, flexDirection: "row", height: BAR_HEIGHT, paddingHorizontal: 4,
    shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 16,
  },
  item: { alignItems: "center", flex: 1, gap: 2, justifyContent: "center", minHeight: 56 },
  pill: { alignItems: "center", borderRadius: 14, height: 30, justifyContent: "center", width: 46 },
  pillActive: { backgroundColor: colors.primarySoft },
  label: { color: colors.textMuted, fontFamily: sansFont, fontSize: 11, fontWeight: "600" },
  labelActive: { color: colors.primary, fontWeight: "700" },
});
