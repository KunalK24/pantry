import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import BottomSheet from "@/components/ui/BottomSheet";
import { FormButton } from "@/components/ui/form";
import { SheetTop } from "@/components/ui/sheet";
import { colors, toneAccents, type ShelfTone } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

export type MenuOption = { label: string; icon?: SymbolViewProps["name"]; onPress: () => void; destructive?: boolean };
type ActionMenu = { tone: ShelfTone; title: string; subtitle?: string; options: MenuOption[] };

let present: ((menu: ActionMenu) => void) | null = null;

/** Shows a bottom sheet of actions in the colours of the section it belongs to. */
export function showActionMenu(menu: ActionMenu) {
  Keyboard.dismiss();
  present?.(menu);
}

/** Draws the menus opened with `showActionMenu`. The root layout holds the only one. */
export function ActionMenuHost() {
  const [shown, setShown] = useState<{ id: number; menu: ActionMenu } | null>(null);

  useEffect(() => {
    let id = 0;
    present = (menu) => setShown({ id: ++id, menu });
    return () => { present = null; };
  }, []);

  if (!shown) return null;
  return <MenuSheet key={shown.id} menu={shown.menu} onClosed={(action) => { setShown(null); action?.(); }} />;
}

function MenuSheet({ menu, onClosed }: { menu: ActionMenu; onClosed: (action?: () => void) => void }) {
  const { tone, title, subtitle, options } = menu;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { soft, ink } = toneAccents[tone];

  // Each action runs once the menu is gone, so it can open a sheet of its own.
  return <BottomSheet isOverlay closeLabel="Close menu" onClosed={onClosed}>{(close) => <>
    <SheetTop tone={tone} title={title} subtitle={subtitle} />
    <View style={[styles.body, { paddingBottom: insets.bottom + 12 }]}>
      <ScrollView alwaysBounceVertical={false} style={[styles.card, { maxHeight: height * 0.45 }]}>
        {options.map(({ label, icon, destructive, onPress }, index) => <Pressable key={`${index}-${label}`} accessibilityRole="button" accessibilityLabel={label} onPress={() => close(onPress)}
          style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && { backgroundColor: soft }]}>
          {icon ? <View style={[styles.icon, { backgroundColor: destructive ? colors.dangerSoft : soft }]}>
            <SymbolView name={icon} tintColor={destructive ? colors.danger : ink} size={17} weight="semibold" />
          </View> : null}
          <Text style={[styles.label, destructive && styles.destructive]}>{label}</Text>
        </Pressable>)}
      </ScrollView>
      <FormButton label="Cancel" variant="secondary" onPress={() => close()} />
    </View>
  </>}</BottomSheet>;
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingHorizontal: 16, paddingTop: 16 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, flexGrow: 0 },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  icon: { alignItems: "center", borderRadius: 12, height: 36, justifyContent: "center", width: 36 },
  label: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  destructive: { color: colors.danger },
});
