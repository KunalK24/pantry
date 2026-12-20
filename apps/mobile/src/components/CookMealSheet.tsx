import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { formatPantryAmount, isCookedMealResponse, isCookingPreview, type CookingPreview, type PlannedMealToCook } from "@/recipes/cooking";
import { sansFont, serifFont } from "@/theme/typography";

const stockChoices = [{ label: "Still have some", value: undefined }, { label: "Used it up", value: "0" }];

export default function CookMealSheet({ recipeId, recipeName, today, plannedMeal, session, onClose, onCooked }: {
  recipeId: string;
  recipeName: string;
  today: string;
  plannedMeal: PlannedMealToCook | null;
  session: Session;
  onClose: () => void;
  onCooked: (cookedMealId: string) => void;
}) {
  const { clearSession } = useAuth();
  const [servings, setServings] = useState(plannedMeal?.plannedServings ?? null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [preview, setPreview] = useState<CookingPreview | null>(null);
  const [loading, setLoading] = useState(true);
  // Amounts left, keyed by pantry item. Items missing from this map keep their stock.
  const [remaining, setRemaining] = useState<Record<string, string | undefined>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const path = `/api/recipes/${encodeURIComponent(recipeId)}/cook-preview?date=${today}${servings ? `&servings=${servings}` : ""}` as const;
    getJson(path, isCookingPreview, session.token, true).then(
      (result) => {
        if (!active) return;
        setPreview(result);
        setRemaining(Object.fromEntries(result.items.flatMap((item) =>
          item.remaining ? [[item.pantryItemId, item.remaining.quantity]] : [])));
        setLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setPreview(null);
        setError("Your pantry could not be checked.");
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, recipeId, requestNumber, servings, session.token, today]);

  function changeServings(next: number) {
    setLoading(true);
    setError(null);
    setServings(next);
  }

  function reloadPreview() {
    setLoading(true);
    setRequestNumber((current) => current + 1);
  }

  function setAmountLeft(pantryItemId: string, quantity: string | undefined) {
    setError(null);
    setRemaining((current) => ({ ...current, [pantryItemId]: quantity }));
  }

  async function save() {
    if (!preview || loading || saving) return;
    const items = preview.items.flatMap((item) => {
      const quantity = remaining[item.pantryItemId]?.trim();
      return quantity === undefined ? [] : [{
        pantryItemId: item.pantryItemId,
        expectedQuantity: item.quantity,
        expectedUnit: item.unit,
        quantity,
        unit: item.remaining?.unit ?? item.unit,
      }];
    });
    if (items.some((item) => !item.quantity)) {
      setError("Enter how much is left, or 0 if you used it up.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await postJson("/api/cooked-meals", {
        id: preview.cookedMealId,
        recipeId,
        servings: preview.servings,
        plannedMeal: plannedMeal ? { date: plannedMeal.date, mealSlot: plannedMeal.mealSlot } : preview.plannedMeal,
        items,
      }, isCookedMealResponse, session.token);
      onCooked(preview.cookedMealId);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(caught instanceof Error ? caught.message : "Your pantry could not be updated.");
      if (caught instanceof ApiError && caught.status === 409) reloadPreview();
    } finally {
      setSaving(false);
    }
  }

  const busy = loading || saving;
  const isDirty = preview?.items.some((item) => remaining[item.pantryItemId] !== item.remaining?.quantity) ?? false;

  function requestClose() {
    if (saving) return;
    if (!isDirty) { onClose(); return; }
    Alert.alert("Close without updating your pantry?", undefined, [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard changes", style: "destructive", onPress: onClose },
    ]);
  }

  const shownServings = preview?.servings;
  const hasChanges = Object.values(remaining).some((quantity) => quantity !== undefined);

  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={requestClose}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Cooked {recipeName}</Text>
          <Pressable accessibilityRole="button" disabled={saving} onPress={requestClose} style={styles.cancel}>
            <Text style={styles.linkText}>Cancel</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.muted}>Check what’s left, then update your pantry.</Text>
          {shownServings ? <View style={styles.servings}>
            <Text style={styles.label}>Servings cooked</Text>
            <View style={styles.stepper}>
              <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" disabled={busy || shownServings <= 1}
                onPress={() => changeServings(shownServings - 1)} style={[styles.step, (busy || shownServings <= 1) && styles.disabled]}>
                <Text style={styles.stepText}>−</Text>
              </Pressable>
              <Text accessibilityLiveRegion="polite" style={styles.servingsCount}>{shownServings}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="More servings" disabled={busy || shownServings >= 10_000}
                onPress={() => changeServings(shownServings + 1)} style={[styles.step, busy && styles.disabled]}>
                <Text style={styles.stepText}>+</Text>
              </Pressable>
            </View>
          </View> : null}
          {!preview && loading ? <ActivityIndicator accessibilityLabel="Checking your pantry" color="#35644f" /> : null}
          {preview?.items.map((item) => {
            const quantity = remaining[item.pantryItemId];
            return <View key={item.pantryItemId} style={[styles.item, item.remaining && styles.itemRow]}>
              <View style={item.remaining ? styles.itemCopy : null}>
                <Text style={styles.label}>{item.name}</Text>
                <Text style={styles.muted}>{item.remaining ? "Had" : "You have"} {formatPantryAmount(item.quantity, item.unit)}</Text>
              </View>
              {item.remaining ? <View style={styles.left}>
                <Text style={styles.muted}>Left</Text>
                <TextInput accessibilityLabel={`${item.name} left`} editable={!busy} maxLength={100} selectTextOnFocus
                  keyboardType="numbers-and-punctuation" onChangeText={(value) => setAmountLeft(item.pantryItemId, value)}
                  style={styles.input} value={quantity ?? ""} />
                {item.remaining.unit ? <Text style={styles.muted}>{item.remaining.unit}</Text> : null}
              </View> : <View style={styles.choices}>
                {stockChoices.map((choice) => {
                  const selected = quantity === choice.value;
                  return <Pressable accessibilityRole="radio" accessibilityLabel={`${item.name}: ${choice.label}`} accessibilityState={{ checked: selected, disabled: busy }}
                    disabled={busy} key={choice.label} onPress={() => setAmountLeft(item.pantryItemId, choice.value)} style={[styles.choice, selected && styles.choiceSelected]}>
                    <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{choice.label}</Text>
                  </Pressable>;
                })}
              </View>}
            </View>;
          })}
          {preview?.missingNames.length ? <Text style={styles.muted}>Not in your pantry: {preview.missingNames.join(", ")}</Text> : null}
        </ScrollView>
        <View style={styles.footer}>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {!preview && !loading ? <Pressable accessibilityRole="button" onPress={() => { setError(null); reloadPreview(); }} style={styles.primary}>
            <Text style={styles.primaryText}>Try again</Text>
          </Pressable> : <Pressable accessibilityRole="button" accessibilityState={{ disabled: !preview || busy }} disabled={!preview || busy}
            onPress={() => void save()} style={[styles.primary, (!preview || busy) && styles.disabled]}>
            <Text style={styles.primaryText}>{saving ? "Updating…" : hasChanges ? "Update pantry" : "Mark as cooked"}</Text>
          </Pressable>}
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: "#f7f6f1", flex: 1 },
  header: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 18 },
  title: { color: "#24342b", flex: 1, fontFamily: serifFont, fontSize: 24, fontWeight: "700" },
  cancel: { justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  linkText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  content: { gap: 12, padding: 18 },
  muted: { color: "#526354", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  label: { color: "#24342b", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  servings: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  stepper: { alignItems: "center", flexDirection: "row", gap: 8 },
  step: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#b9cbbb", borderRadius: 10, borderWidth: 1, height: 44, justifyContent: "center", width: 44 },
  stepText: { color: "#35644f", fontFamily: sansFont, fontSize: 20, fontWeight: "700" },
  servingsCount: { color: "#24342b", fontFamily: sansFont, fontSize: 17, fontWeight: "700", minWidth: 32, textAlign: "center" },
  item: { backgroundColor: "#ffffff", borderColor: "#e2e4da", borderRadius: 14, borderWidth: 1, gap: 10, padding: 14 },
  itemRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  itemCopy: { flex: 1, minWidth: 0 },
  left: { alignItems: "center", flexDirection: "row", gap: 8 },
  input: { backgroundColor: "#ffffff", borderColor: "#b9cbbb", borderRadius: 10, borderWidth: 1, color: "#24342b", fontFamily: sansFont, fontSize: 16, minHeight: 44, minWidth: 76, paddingHorizontal: 12, textAlign: "right" },
  choices: { flexDirection: "row", gap: 8 },
  choice: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d5ddd3", borderRadius: 10, borderWidth: 1, flex: 1, justifyContent: "center", minHeight: 44 },
  choiceSelected: { backgroundColor: "#edf4eb", borderColor: "#35644f" },
  choiceText: { color: "#69766c", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  choiceTextSelected: { color: "#24342b" },
  footer: { borderTopColor: "#dce3d7", borderTopWidth: 1, gap: 10, padding: 18 },
  primary: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 50 },
  primaryText: { color: "#ffffff", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  error: { color: "#9b4f40", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
});
