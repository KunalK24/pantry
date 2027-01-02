import { suggestIngredients } from "@pantry/shared/ingredient-bank";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FoodTile } from "@/components/ui/form";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

// Few enough to stay above the keyboard.
const MAX_SUGGESTIONS = 5;

/** Foods from the ingredient bank that fit what is being typed. Shows nothing when none do. */
export default function IngredientSuggestions({ typed, pantryNames, onPick }: {
  typed: string;
  pantryNames: readonly string[];
  onPick: (name: string) => void;
}) {
  const suggestions = suggestIngredients(typed, pantryNames, MAX_SUGGESTIONS);
  if (!suggestions.length) return null;

  return <View style={styles.list}>
    {suggestions.map(({ name, matchedName, isInPantry }) => <Pressable key={name} accessibilityRole="button"
      accessibilityLabel={[name, matchedName, isInPantry ? "in pantry" : null].filter(Boolean).join(", ")} accessibilityHint="Uses this name"
      onPress={() => onPick(name)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <FoodTile name={name} tone="pantry" size={32} />
      <Text numberOfLines={2} style={styles.name}>{name}{matchedName ? <Text style={styles.matchedName}>{`  ${matchedName}`}</Text> : null}</Text>
      {isInPantry ? <Text maxFontSizeMultiplier={1.4} style={styles.badge}>In pantry</Text> : null}
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  list: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  row: { alignItems: "center", borderRadius: 12, flexDirection: "row", gap: 12, minHeight: 44, paddingHorizontal: 6 },
  pressed: { backgroundColor: colors.field },
  name: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  matchedName: { color: colors.textMuted, fontSize: 14, fontWeight: "400" },
  badge: {
    backgroundColor: colors.primarySoft, borderRadius: 11, color: colors.primary, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden",
    paddingHorizontal: 9, paddingVertical: 4,
  },
});
