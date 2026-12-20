import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { GroceryItem } from "@pantry/shared/grocery";
import { sansFont, serifFont } from "@/theme/typography";

export default function GroceryBuildRow({ item, pantryAmounts, disabled, onDelete }: {
  item: GroceryItem;
  pantryAmounts?: string[];
  disabled: boolean;
  onDelete: () => Promise<boolean>;
}) {
  return <View style={styles.row}>
    <View style={styles.copy}>
      <Text style={styles.name}>{item.name}</Text>
      {pantryAmounts?.length ? <Text style={styles.pantryAmount}>In pantry: {pantryAmounts.join(" · ")}</Text> : null}
    </View>
    {item.checked ? <Text style={styles.checked}>✓</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name} from grocery list`}
      disabled={disabled} onPress={() => { void onDelete(); }} style={styles.removeButton}>
      <SymbolView name={{ ios: "trash", android: "delete", web: "delete" }} tintColor="#a12f2f" size={21} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e5e1d8", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 70, paddingLeft: 14, paddingRight: 6, paddingVertical: 8 },
  copy: { flex: 1, gap: 3, minWidth: 0 },
  name: { color: "#24342b", fontFamily: serifFont, fontSize: 18, fontWeight: "700", lineHeight: 23 },
  pantryAmount: { color: "#35644f", fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  checked: { color: "#35644f", fontFamily: sansFont, fontSize: 18, fontWeight: "700" },
  removeButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
});
