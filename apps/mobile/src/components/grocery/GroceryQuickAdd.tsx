import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { FoodTile, placeholderColor } from "@/components/ui/form";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/**
 * The field above the list. Return adds the item and keeps the keyboard up for the next one. Names typed during a
 * save wait their turn, and stay here to try again if saving fails.
 */
export default function GroceryQuickAdd({ busy, onAdd }: { busy: boolean; onAdd: (names: string[]) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const name = text.trim();

  useEffect(() => {
    if (busy || failed || saving.current || waiting.length === 0) return;
    saving.current = true;
    void onAdd(waiting).then((saved) => {
      saving.current = false;
      if (saved) {
        setWaiting((names) => names.slice(waiting.length));
        AccessibilityInfo.announceForAccessibility(`${waiting.join(", ")} added`);
      } else setFailed(true);
    });
  });

  // Return passes its own text, because a quick typist can press it before the last letters reach `text`.
  function add(typed: string) {
    const added = typed.trim();
    if (!added) { Keyboard.dismiss(); return; }
    setWaiting((names) => [...names, added]);
    setFailed(false);
    setText("");
  }

  return <View style={styles.wrap}>
    <View style={styles.field}>
      {name ? <FoodTile name={name} tone="groceries" size={32} /> : <View style={styles.icon}>
        <SymbolView name={{ ios: "plus", android: "add", web: "add" }} size={17} tintColor={colors.primary} weight="semibold" />
      </View>}
      <TextInput accessibilityLabel="Add an item" maxLength={200} onChangeText={setText} onSubmitEditing={(event) => add(event.nativeEvent.text)} placeholder="Add an item"
        placeholderTextColor={placeholderColor} returnKeyType="done" style={styles.input} submitBehavior="submit" value={text} />
      {name ? <Pressable accessibilityRole="button" accessibilityLabel={`Add ${name}`} hitSlop={6} onPress={() => add(text)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={1.4} style={styles.buttonText}>Add</Text>
      </Pressable> : waiting.length && !failed ? <ActivityIndicator accessibilityLabel="Saving" color={colors.primary} style={styles.saving} /> : null}
    </View>
    {failed ? <View style={styles.failed}>
      <Text accessibilityRole="alert" numberOfLines={2} style={styles.failedText}>{waiting.join(", ")} not added yet.</Text>
      <Pressable accessibilityRole="button" disabled={busy} hitSlop={10} onPress={() => setFailed(false)}><Text style={styles.link}>Try again</Text></Pressable>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { setWaiting([]); setFailed(false); }}><Text style={styles.link}>Discard</Text></Pressable>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  field: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, flexDirection: "row", gap: 6,
    minHeight: 48, paddingLeft: 8, paddingRight: 6,
  },
  icon: { alignItems: "center", height: 32, justifyContent: "center", width: 32 },
  input: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, minHeight: 46, paddingVertical: 0 },
  button: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 16 },
  buttonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.7 },
  saving: { marginRight: 10 },
  failed: { alignItems: "center", flexDirection: "row", gap: 14, paddingHorizontal: 8 },
  failedText: { color: colors.danger, flex: 1, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  link: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
});
