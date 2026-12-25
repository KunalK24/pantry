import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** A rounded search box with a clear button. It grows to fill its row. */
export default function SearchField({ label, placeholder, value, onChange }: {
  label: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  return <View style={styles.field}>
    <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor={colors.textMuted} size={17} />
    <TextInput accessibilityLabel={label} autoCorrect={false} clearButtonMode="never" onChangeText={onChange}
      placeholder={placeholder} placeholderTextColor="#8a958c" returnKeyType="search" style={styles.input} value={value} />
    {value ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => onChange("")} style={styles.clear}>
      <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }} tintColor="#9aa59c" size={17} />
    </Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: "#cfc9ba", borderRadius: 22, borderWidth: 1, flex: 1, flexDirection: "row", gap: 8,
    height: 44, paddingLeft: 14, paddingRight: 8,
  },
  input: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, minWidth: 0, paddingVertical: 0 },
  clear: { alignItems: "center", height: 32, justifyContent: "center", width: 28 },
});
