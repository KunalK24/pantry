import { recipeSourceName } from "@pantry/shared/friends";
import type { IngredientAvailability, RecipeIngredient } from "@pantry/shared/recipe";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { availabilityNote } from "@/recipes/availability";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

export function RoundButton({ icon, label, onPress, disabled = false, busy = false, selected, tint = colors.text }: {
  icon: SymbolViewProps["name"]; label: string; onPress: () => void; disabled?: boolean; busy?: boolean; selected?: boolean; tint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy, selected }}
    disabled={disabled || busy} hitSlop={4} onPress={onPress} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
    {busy ? <ActivityIndicator color={colors.danger} /> : <SymbolView name={icon} size={18} tintColor={tint} weight="semibold" />}
  </Pressable>;
}

export function Fact({ icon, text, strong = false }: { icon: SymbolViewProps["name"]; text: string; strong?: boolean }) {
  return <View style={[styles.fact, strong && styles.factStrong]}>
    <SymbolView name={icon} size={14} tintColor={colors.primary} />
    <Text style={styles.factText}>{text}</Text>
  </View>;
}

/** Each ingredient, with what the pantry has of it once that is known. */
export function IngredientsCard({ ingredients, rows }: { ingredients: RecipeIngredient[]; rows: IngredientAvailability[] | null }) {
  return <View style={styles.card}>
    {ingredients.map((ingredient, index) => {
      const row = rows?.[index] ?? null;
      const amount = [ingredient.quantity, ingredient.unit].filter(Boolean).join(" ");
      return <View key={`${index}-${ingredient.name}`} style={[styles.ingredient, index > 0 && styles.ingredientDivider]}>
        <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.dot, row ? dotStyles[row.isAssumed ? "unknown" : row.status] : styles.dotPending]} />
        <View style={styles.ingredientText}>
          <Text style={styles.ingredientName}>{ingredient.name}</Text>
          {row ? <Text style={[styles.note, noteStyles[row.isAssumed ? "unknown" : row.status]]}>{row.status === "missing" ? "Not in your pantry" : availabilityNote(row)}</Text> : null}
        </View>
        {amount ? <Text style={styles.amount}>{amount}</Text> : null}
      </View>;
    })}
  </View>;
}

export function RecipeStepList({ steps }: { steps: string[] }) {
  if (!steps.length) return <Text style={styles.noSteps}>No steps added.</Text>;
  return <>{steps.map((step, index) => <View key={index} style={styles.step}>
    <Text style={styles.stepNumber}>{index + 1}</Text>
    <Text style={styles.stepText}>{step}</Text>
  </View>)}</>;
}

/** Credits the page a recipe was imported from. */
export function RecipeSource({ sourceUrl }: { sourceUrl?: string | null }) {
  const name = recipeSourceName(sourceUrl);
  return sourceUrl && name ? <Text accessibilityRole="link" accessibilityLabel={`Source: ${name}`}
    onPress={() => { Linking.openURL(sourceUrl).catch(() => undefined); }} style={styles.source}>
    Source: <Text style={styles.sourceName}>{name}</Text>
  </Text> : null;
}

const styles = StyleSheet.create({
  noSteps: { color: colors.textMuted, fontFamily: sansFont, fontSize: 16 },
  round: {
    alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.94)", borderRadius: 20, height: 40, justifyContent: "center", width: 40,
    shadowColor: "#000000", shadowOffset: { height: 2, width: 0 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 3,
  },
  fact: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 14, flexDirection: "row", gap: 6, minHeight: 28, paddingHorizontal: 10 },
  factStrong: { backgroundColor: colors.mustard },
  factText: { color: colors.text, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  card: { backgroundColor: colors.mustardSoft, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4 },
  ingredient: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 52, paddingVertical: 10 },
  ingredientDivider: { borderTopColor: "#dccfa9", borderTopWidth: StyleSheet.hairlineWidth },
  ingredientText: { flex: 1, gap: 2 },
  ingredientName: { color: colors.text, fontFamily: sansFont, fontSize: 16, lineHeight: 21 },
  amount: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, fontWeight: "600", maxWidth: "40%", textAlign: "right" },
  note: { fontFamily: sansFont, fontSize: 13, lineHeight: 17 },
  dot: { borderRadius: 4, height: 8, width: 8 },
  dotPending: { backgroundColor: "#dccfa9" },
  step: { flexDirection: "row", gap: 8, paddingBottom: 6 },
  // Wide enough for "10" so step text lines up.
  stepNumber: { color: colors.accent, fontFamily: serifFont, fontSize: 24, fontWeight: "700", lineHeight: 28, minWidth: 34 },
  stepText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, lineHeight: 25 },
  pressed: { opacity: 0.75 },
  source: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  sourceName: { color: colors.primary, fontWeight: "700", textDecorationLine: "underline" },
});

const dotStyles = StyleSheet.create({
  full: { backgroundColor: colors.primary },
  partial: { backgroundColor: colors.warning },
  missing: { backgroundColor: colors.danger },
  unknown: { backgroundColor: colors.textMuted },
});

const noteStyles = StyleSheet.create({
  full: { color: colors.primary },
  partial: { color: colors.warning },
  missing: { color: colors.danger },
  unknown: { color: colors.textMuted },
});
