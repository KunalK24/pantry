import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, deleteJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CookMealSheet from "@/components/CookMealSheet";
import { isUndoCookedMealResponse, localDateKey, type PlannedMealToCook } from "@/recipes/cooking";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** "Mark as cooked", its review sheet, and Undo. */
export default function CookedMealAction({ recipeId, recipeName, plannedMeal = null, initialCookedMealId = null, session, onPantryChange }: {
  recipeId: string;
  recipeName: string;
  plannedMeal?: PlannedMealToCook | null;
  initialCookedMealId?: string | null;
  session: Session;
  onPantryChange: () => void;
}) {
  const { clearSession } = useAuth();
  // A change made here applies until the plan reloads with its own value.
  const [localChange, setLocalChange] = useState<{ from: string | null; to: string | null } | null>(null);
  const cookedMealId = localChange?.from === initialCookedMealId ? localChange.to : initialCookedMealId;
  const [cookDate, setCookDate] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  async function undo() {
    if (!cookedMealId || undoing) return;
    setUndoing(true);
    try {
      const { unrestoredNames } = await deleteJson(`/api/cooked-meals/${cookedMealId}`, isUndoCookedMealResponse, session.token)
        .catch((caught: unknown) => {
          // Already undone somewhere else.
          if (caught instanceof ApiError && caught.status === 404) return { unrestoredNames: [] };
          throw caught;
        });
      setLocalChange({ from: initialCookedMealId, to: null });
      if (unrestoredNames.length) {
        Alert.alert("Check your pantry", `These changed since you cooked, so they were left as they are: ${unrestoredNames.join(", ")}.`);
      }
      onPantryChange();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Could not undo", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      setUndoing(false);
    }
  }

  return <View style={styles.row}>
    {cookedMealId ? <>
      <View accessibilityLiveRegion="polite" style={styles.cooked}>
        <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }} size={15} tintColor={colors.primary} />
        <Text style={styles.cookedText}>Cooked</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Undo cooking ${recipeName}`} disabled={undoing} hitSlop={5} onPress={() => void undo()} style={styles.undo}>
        {undoing ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.undoText}>Undo</Text>}
      </Pressable>
    </> : <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${recipeName} as cooked`} hitSlop={5}
      onPress={() => setCookDate(localDateKey(new Date()))} style={({ pressed }) => [styles.cook, pressed && styles.pressed]}>
      <SymbolView name={{ ios: "fork.knife", android: "restaurant", web: "restaurant" }} size={13} tintColor={colors.primary} weight="semibold" />
      <Text style={styles.cookText}>Mark as cooked</Text>
    </Pressable>}
    {cookDate ? <CookMealSheet recipeId={recipeId} recipeName={recipeName} today={cookDate} plannedMeal={plannedMeal} session={session}
      onClose={() => setCookDate(null)}
      onCooked={(id) => { setLocalChange({ from: initialCookedMealId, to: id }); setCookDate(null); onPantryChange(); }} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 34 },
  cook: {
    alignItems: "center", backgroundColor: colors.recipeCard, borderColor: "#cfc9ba", borderRadius: 19, borderWidth: 1, flexDirection: "row", gap: 6, justifyContent: "center", minHeight: 38, paddingHorizontal: 16,
  },
  pressed: { opacity: 0.7 },
  cookText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  cooked: { alignItems: "center", flexDirection: "row", gap: 5 },
  cookedText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  undo: { justifyContent: "center", minHeight: 34, paddingHorizontal: 6 },
  undoText: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
});
