import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { Banner, FormButton, FormSection, formStyles, FormInput } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { formatPantryAmount, isCookedMealResponse, isCookingPreview, type CookingPreview, type PlannedMealToCook } from "@/recipes/cooking";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

const stockChoices = [{ label: "Still have some", value: undefined }, { label: "Used it up", value: "0" }];

/** A recipe, or a planned meal that has none. */
export type MealToCook = { recipeId: string; simpleMealId?: undefined } | { simpleMealId: string; recipeId?: undefined };

export default function CookMealSheet({ recipeId, simpleMealId, name, today, plannedMeal, session, onClose, onCooked }: MealToCook & {
  name: string;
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
    const path = simpleMealId ? `/api/simple-meals/${encodeURIComponent(simpleMealId)}/cook-preview` as const
      : `/api/recipes/${encodeURIComponent(recipeId ?? "")}/cook-preview?date=${today}${servings ? `&servings=${servings}` : ""}` as const;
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
  }, [clearSession, recipeId, requestNumber, servings, session.token, simpleMealId, today]);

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
        simpleMealId,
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

  const doneLabel = simpleMealId ? "Mark as done" : "Mark as cooked";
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
      <SafeAreaView edges={["bottom"]} style={styles.screen}>
        <SheetHeader tone="planner" title={doneLabel} subtitle={name} left={{ label: "Cancel", onPress: requestClose, disabled: saving }} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.intro}>
            <Text style={formStyles.hint}>Check what’s left, then update your pantry.</Text>
          </View>
          {shownServings ? <View style={styles.servings}>
            <Text style={styles.label}>Servings cooked</Text>
            <View style={styles.stepper}>
              <StepButton icon={{ ios: "minus", android: "remove", web: "remove" }} label="Fewer servings" disabled={busy || shownServings <= 1}
                onPress={() => changeServings(shownServings - 1)} />
              <Text accessibilityLiveRegion="polite" style={styles.servingsCount}>{shownServings}</Text>
              <StepButton icon={{ ios: "plus", android: "add", web: "add" }} label="More servings" disabled={busy || shownServings >= 10_000}
                onPress={() => changeServings(shownServings + 1)} />
            </View>
          </View> : null}
          {!preview && loading ? <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={formStyles.hint}>Checking your pantry…</Text>
          </View> : null}
          {preview?.items.length ? <FormSection title="From your pantry">
            {preview.items.map((item, index) => {
              const quantity = remaining[item.pantryItemId];
              return <View key={item.pantryItemId} style={[styles.item, index > 0 && styles.itemDivider]}>
                <View style={styles.itemTop}>
                  <View style={formStyles.grow}>
                    <Text style={styles.label}>{item.name}</Text>
                    <Text style={formStyles.hint}>{item.remaining ? "Had" : "You have"} {formatPantryAmount(item.quantity, item.unit)}</Text>
                  </View>
                  {item.remaining ? <View style={styles.left}>
                    <Text style={formStyles.hint}>Left</Text>
                    <FormInput accessibilityLabel={`${item.name} left`} editable={!busy} maxLength={100} selectTextOnFocus
                      keyboardType="numbers-and-punctuation" onChangeText={(value) => setAmountLeft(item.pantryItemId, value)}
                      style={styles.input} value={quantity ?? ""} />
                    {item.remaining.unit ? <Text style={styles.unit} numberOfLines={1}>{item.remaining.unit}</Text> : null}
                  </View> : null}
                </View>
                {item.remaining ? null : <View style={styles.segments} accessibilityRole="radiogroup">
                  {stockChoices.map((choice) => {
                    const selected = quantity === choice.value;
                    return <Pressable accessibilityRole="radio" accessibilityLabel={`${item.name}: ${choice.label}`} accessibilityState={{ checked: selected, disabled: busy }}
                      disabled={busy} key={choice.label} onPress={() => setAmountLeft(item.pantryItemId, choice.value)} style={[styles.segment, selected && styles.segmentSelected]}>
                      <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{choice.label}</Text>
                    </Pressable>;
                  })}
                </View>}
              </View>;
            })}
          </FormSection> : null}
          {preview?.missingNames.length ? <Text style={[formStyles.hint, styles.missing]}>Not in your pantry: {preview.missingNames.join(", ")}</Text> : null}
        </ScrollView>
        <View style={styles.footer}>
          {error ? <Banner>{error}</Banner> : null}
          {!preview && !loading
            ? <FormButton label="Try again" variant="secondary" onPress={() => { setError(null); reloadPreview(); }} />
            : <FormButton label={hasChanges ? "Update pantry" : doneLabel} busy={saving} disabled={!preview || loading} onPress={() => void save()} />}
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

function StepButton({ icon, label, disabled, onPress }: { icon: SymbolViewProps["name"]; label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={4} onPress={onPress}
    style={[styles.step, disabled && styles.dimmed]}>
    <SymbolView name={icon} size={15} tintColor={colors.primary} weight="semibold" />
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 18, padding: 16, paddingBottom: 24 },
  intro: { gap: 4, paddingHorizontal: 4 },
  label: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  servings: {
    alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 14, paddingVertical: 10,
  },
  dimmed: { opacity: 0.4 },
  stepper: { alignItems: "center", backgroundColor: colors.field, borderColor: colors.fieldBorder, borderRadius: 14, borderWidth: 1, flexDirection: "row" },
  step: { alignItems: "center", height: 40, justifyContent: "center", width: 40 },
  servingsCount: { color: colors.text, fontFamily: sansFont, fontSize: 17, fontWeight: "700", minWidth: 28, textAlign: "center" },
  loading: { alignItems: "center", gap: 10, paddingVertical: 32 },
  item: { gap: 10 },
  itemDivider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  itemTop: { alignItems: "center", flexDirection: "row", gap: 12 },
  left: { alignItems: "center", flexDirection: "row", gap: 8 },
  input: {
    fontWeight: "600", minWidth: 64, paddingHorizontal: 10, textAlign: "right",
  },
  unit: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, maxWidth: 72 },
  segments: { backgroundColor: colors.plumSoft, borderRadius: 20, flexDirection: "row", padding: 3 },
  segment: { alignItems: "center", borderRadius: 17, flex: 1, justifyContent: "center", minHeight: 36 },
  segmentSelected: { backgroundColor: colors.plum },
  segmentText: { color: colors.plum, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  segmentTextSelected: { color: colors.onPrimary },
  missing: { paddingHorizontal: 4 },
  footer: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, gap: 10, paddingHorizontal: 16, paddingTop: 12 },
});
