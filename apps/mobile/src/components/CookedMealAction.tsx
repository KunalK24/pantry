import { newSimpleMealId } from "@pantry/shared/simple-meal";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, deleteJson, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CookMealSheet, { type MealToCook } from "@/components/CookMealSheet";
import { isCookedMealResponse, isUndoCookedMealResponse, localDateKey, type PlannedMealToCook } from "@/recipes/cooking";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** "Mark as cooked", its review sheet, and Undo. A meal without a recipe is "done" instead, since it may not be cooked. */
export default function CookedMealAction({ name, plannedMeal = null, initialCookedMealId = null, hasNothingToCheck = false, session, onPantryChange, ...meal }: MealToCook & {
  name: string;
  plannedMeal?: PlannedMealToCook | null;
  initialCookedMealId?: string | null;
  /** The meal lists no ingredients, so it is marked at once. */
  hasNothingToCheck?: boolean;
  session: Session;
  onPantryChange: () => void;
}) {
  const { clearSession } = useAuth();
  const doneWord = meal.simpleMealId ? "done" : "cooked";
  // A change made here applies until the plan reloads with its own value.
  const [localChange, setLocalChange] = useState<{ from: string | null; to: string | null } | null>(null);
  const cookedMealId = localChange?.from === initialCookedMealId ? localChange.to : initialCookedMealId;
  const [cookDate, setCookDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function markDone() {
    if (busy) return;
    const id = newSimpleMealId();
    setBusy(true);
    try {
      await postJson("/api/cooked-meals", { id, ...meal, servings: null, plannedMeal: null, items: [] }, isCookedMealResponse, session.token);
      setLocalChange({ from: initialCookedMealId, to: id });
      onPantryChange();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Could not mark as done", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!cookedMealId || busy) return;
    setBusy(true);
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
      setBusy(false);
    }
  }

  return <View style={styles.row}>
    {cookedMealId ? <>
      <View accessibilityLiveRegion="polite" style={styles.cooked}>
        <SymbolView name={{ ios: "checkmark.circle.fill", android: "check_circle", web: "check_circle" }} size={15} tintColor={colors.primary} />
        <Text style={styles.cookedText}>{meal.simpleMealId ? "Done" : "Cooked"}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={meal.simpleMealId ? `Undo ${name}` : `Undo cooking ${name}`} disabled={busy} hitSlop={5} onPress={() => void undo()} style={styles.undo}>
        {busy ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.undoText}>Undo</Text>}
      </Pressable>
    </> : <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${name} as ${doneWord}`} disabled={busy} hitSlop={5}
      onPress={() => { if (hasNothingToCheck) void markDone(); else setCookDate(localDateKey(new Date())); }} style={({ pressed }) => [styles.cook, pressed && styles.pressed]}>
      <SymbolView name={meal.simpleMealId ? { ios: "checkmark", android: "check", web: "check" } : { ios: "fork.knife", android: "restaurant", web: "restaurant" }} size={13} tintColor={colors.primary} weight="semibold" />
      <Text style={styles.cookText}>Mark as {doneWord}</Text>
    </Pressable>}
    {cookDate ? <CookMealSheet {...meal} name={name} today={cookDate} plannedMeal={plannedMeal} session={session}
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
