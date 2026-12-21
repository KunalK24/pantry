import type { RecipeSummary } from "@pantry/shared/recipe";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";

import RecipeCover from "@/components/RecipeCover";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

/** One planned recipe: tap to open it, step its servings, or use ⋯ to copy or remove it. */
export default function PlannedMealRow({ recipe, plannedServings, cooked, first, disabled, token, onOpen, onServings, onMore }: {
  recipe: RecipeSummary | undefined;
  plannedServings: number | null;
  cooked: boolean;
  first: boolean;
  disabled: boolean;
  token: string;
  onOpen: () => void;
  /** Null goes back to one full batch. */
  onServings: (servings: number | null) => void;
  onMore: () => void;
}) {
  const name = recipe?.name ?? "Recipe no longer available";
  const yieldCount = recipe?.servings ?? null;
  const servings = plannedServings ?? yieldCount;
  const step = (change: number) => {
    if (servings === null || yieldCount === null) return;
    const next = Math.max(1, Math.min(10_000, servings + change));
    onServings(next === yieldCount ? null : next);
  };

  return <View style={[styles.row, !first && styles.divider]}>
    <Pressable accessibilityRole="link" accessibilityLabel={`Open ${name}`} disabled={!recipe} onPress={onOpen}
      style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
      {recipe ? <RecipeCover recipe={recipe} style={styles.cover} token={token} /> : <View style={[styles.cover, styles.missing]} />}
      <View style={styles.copy}>
        <Text numberOfLines={2} style={[styles.name, !recipe && styles.missingText]}>{name}</Text>
        {cooked ? <View style={styles.cooked}>
          <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }} tintColor={colors.primary} size={12} />
          <Text style={styles.cookedText}>Cooked</Text>
        </View> : null}
      </View>
    </Pressable>
    {servings !== null && yieldCount !== null ? <View style={styles.stepper} accessible accessibilityRole="adjustable"
      accessibilityLabel={`Servings for ${name}`} accessibilityValue={{ text: `${servings} ${servings === 1 ? "serving" : "servings"}` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => { if (!disabled) step(event.nativeEvent.actionName === "increment" ? 1 : -1); }}>
      <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" disabled={disabled || servings <= 1}
        hitSlop={6} onPress={() => step(-1)} style={styles.stepButton}>
        <SymbolView name={{ ios: "minus", android: "remove", web: "remove" }} tintColor={servings <= 1 ? colors.border : colors.primary} size={11} weight="bold" />
      </Pressable>
      <View style={styles.stepValue}>
        <Text style={styles.stepNumber}>{servings}</Text>
        <Text style={styles.stepUnit}>serv.</Text>
      </View>
      <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" disabled={disabled}
        hitSlop={6} onPress={() => step(1)} style={styles.stepButton}>
        <SymbolView name={{ ios: "plus", android: "add", web: "add" }} tintColor={colors.primary} size={11} weight="bold" />
      </Pressable>
    </View> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={`More for ${name}`} disabled={disabled} hitSlop={4} onPress={onMore} style={styles.more}>
      <SymbolView name={{ ios: "ellipsis", android: "more_horiz", web: "more_horiz" }} tintColor={colors.textMuted} size={16} weight="semibold" />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 6, minHeight: 76, paddingLeft: 10, paddingRight: 4 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  main: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12, paddingVertical: 8 },
  pressed: { opacity: 0.6 },
  cover: { borderRadius: 12, height: 56, width: 56 },
  missing: { backgroundColor: colors.surfaceMuted },
  copy: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 16, fontWeight: "700", lineHeight: 20 },
  missingText: { color: colors.textMuted, fontFamily: sansFont, fontWeight: "500" },
  cooked: { alignItems: "center", flexDirection: "row", gap: 4 },
  cookedText: { color: colors.primary, fontFamily: sansFont, fontSize: 12, fontWeight: "600" },
  stepper: { alignItems: "center", backgroundColor: colors.background, borderRadius: 15, flexDirection: "row", height: 30 },
  stepButton: { alignItems: "center", height: 30, justifyContent: "center", width: 26 },
  stepValue: { alignItems: "baseline", flexDirection: "row", gap: 2, minWidth: 34, justifyContent: "center" },
  stepNumber: { color: colors.text, fontFamily: sansFont, fontSize: 14, fontVariant: ["tabular-nums"], fontWeight: "700" },
  stepUnit: { color: colors.textMuted, fontFamily: sansFont, fontSize: 11 },
  more: { alignItems: "center", height: 44, justifyContent: "center", width: 36 },
});
