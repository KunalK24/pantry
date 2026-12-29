import { isRecipeDetail, type RecipeDetail, type RecipeSummary } from "@pantry/shared/recipe";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, postJson, putJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { leaveRecipeScreen } from "@/navigation/back";
import RecipeCoverEditor from "@/components/RecipeCoverEditor";
import { AddRowButton, Banner, ChipGroup, Field, FormSection, IconButton, SheetHeader, formStyles, placeholderColor } from "@/components/ui/form";
import type { RecipeEditorDraft, RecipeImportDraft } from "@/recipes/import";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

type IngredientDraft = {
  id: number; name: string; quantity: string; unit: string;
  originalName: string; brand: string | null; modifiers: string[];
  packageQuantity: string | null; packageUnit: string | null;
};
type StepDraft = { id: number; text: string };
type MealType = NonNullable<RecipeSummary["mealType"]>;
const mealTypes: MealType[] = ["breakfast", "lunch", "dinner", "snack", "dessert"];
const emptyIngredient = (id: number): IngredientDraft => ({
  id, name: "", quantity: "", unit: "", originalName: "", brand: null,
  modifiers: [], packageQuantity: null, packageUnit: null,
});

export default function CreateRecipeScreen({ session, initialRecipe, importDraft, initialEditorDraft, onEditorDraftChange, onImportedSave, onBack, imageCandidateAvailable = false, importNeedsInput = false }: {
  session: Session;
  initialRecipe?: RecipeDetail;
  importDraft?: RecipeImportDraft;
  initialEditorDraft?: RecipeEditorDraft | null;
  onEditorDraftChange?: (draft: RecipeEditorDraft) => void;
  onImportedSave?: () => void;
  onBack?: () => void;
  imageCandidateAvailable?: boolean;
  importNeedsInput?: boolean;
}) {
  const { clearSession } = useAuth();
  const source = initialRecipe ?? importDraft;
  const [name, setName] = useState(initialEditorDraft?.name ?? source?.name ?? "");
  const [description, setDescription] = useState(initialEditorDraft?.description ?? source?.description ?? "");
  const [mealType, setMealType] = useState<MealType | null>(initialEditorDraft?.mealType ?? source?.mealType ?? null);
  const [time, setTime] = useState(initialEditorDraft?.time ?? source?.timeMinutes?.toString() ?? "");
  const [servings, setServings] = useState(initialEditorDraft?.servings ?? source?.servings?.toString() ?? "");
  const [ingredients, setIngredients] = useState<IngredientDraft[]>(initialEditorDraft?.ingredients ?? source?.ingredients.map((item, id) => ({
    id, name: item.name, quantity: item.quantity ?? "", unit: item.unit ?? "",
    originalName: item.name, brand: item.brand ?? null, modifiers: item.modifiers ?? [],
    packageQuantity: item.packageQuantity ?? null, packageUnit: item.packageUnit ?? null,
  })) ?? [emptyIngredient(0)]);
  const [steps, setSteps] = useState<StepDraft[]>(initialEditorDraft?.steps ?? source?.instructions.map((text, id) => ({ id, text })) ?? [{ id: 0, text: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverSelected, setCoverSelected] = useState(false);
  const savingRef = useRef(false);
  const nextId = useRef(Math.max(0, ...ingredients.map((item) => item.id)) + 1);
  const nextStepId = useRef(Math.max(0, ...steps.map((item) => item.id)) + 1);
  useEffect(() => {
    onEditorDraftChange?.({ name, description, mealType, time, servings, ingredients, steps });
  }, [onEditorDraftChange, name, description, mealType, time, servings, ingredients, steps]);

  function updateIngredient(id: number, field: "name" | "quantity" | "unit", value: string) {
    setIngredients((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
    setError(null);
  }

  async function save() {
    if (savingRef.current || coverBusy || coverSelected) return;
    const recipeName = name.trim();
    const recipeDescription = description.trim();
    const instructions = steps.map((step) => step.text.trim());
    const parsedIngredients = ingredients.map((item) => ({
      name: item.name.trim(), quantity: item.quantity.trim(), unit: item.unit.trim(),
      ...(source && item.originalName === item.name.trim() ? {
        brand: item.brand, modifiers: item.modifiers,
        packageQuantity: item.packageQuantity, packageUnit: item.packageUnit,
      } : {}),
    }));
    const minutes = time.trim() === "" ? null : Number(time.trim());
    const yieldCount = servings.trim() === "" ? null : Number(servings.trim());

    if (!recipeName || recipeName.length > 200) {
      setError("Enter a recipe name of up to 200 characters."); return;
    }
    if (recipeDescription.length > 2000) {
      setError("Keep the description under 2,000 characters."); return;
    }
    if (minutes !== null && (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 2_147_483_647)) {
      setError("Enter a whole number of minutes greater than zero."); return;
    }
    if (yieldCount !== null && (!Number.isSafeInteger(yieldCount) || yieldCount < 1 || yieldCount > 10_000)) {
      setError("Enter 1–10,000 servings, or leave the yield blank."); return;
    }
    if (parsedIngredients.length < 1 || parsedIngredients.length > 100 || parsedIngredients.some((item) =>
      !item.name || item.name.length > 200 || !item.quantity || item.quantity.length > 100 || item.unit.length > 100)) {
      setError("Add 1–100 ingredients, each with a name and quantity."); return;
    }
    if (instructions.length < 1 || instructions.length > 100 || instructions.some((step) => !step) ||
      instructions.some((step) => step.length > 20000) || instructions.join("").length > 20000) {
      setError("Add 1–100 instruction lines (up to 20,000 characters total)."); return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: recipeName,
        ...(recipeDescription ? { description: recipeDescription } : {}),
        instructions,
        mealType,
        timeMinutes: minutes,
        servings: yieldCount,
        ingredients: parsedIngredients.map((item) => ({
          name: item.name, quantity: item.quantity, ...(item.unit ? { unit: item.unit } : {}),
          ...("brand" in item ? { brand: item.brand, modifiers: item.modifiers, packageQuantity: item.packageQuantity, packageUnit: item.packageUnit } : {}),
        })),
      };
      if (initialRecipe) {
        await putJson(`/api/recipes/${encodeURIComponent(initialRecipe.id)}`, body, isRecipeDetail, session.token);
        router.dismissTo({ pathname: "/recipes/[id]", params: { id: initialRecipe.id } });
      } else {
        const created = await postJson("/api/recipes", { ...body, ...(importDraft?.sourceUrl ? { sourceUrl: importDraft.sourceUrl } : {}) }, isRecipeDetail, session.token);
        if (importDraft) onImportedSave?.();
        router.replace({ pathname: "/recipes/[id]", params: { id: created.id } });
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession(); return;
      }
      if (caught instanceof ApiError && caught.status === 404) {
        setError("Recipe no longer exists. Return to Recipe book and refresh the list."); return;
      }
      setError(caught instanceof ApiError && caught.status === 400
        ? "Check the recipe fields and try again."
        : caught instanceof Error ? caught.message : "Unable to save this recipe.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function moveStep(id: number, change: -1 | 1) {
    setSteps((current) => {
      const position = current.findIndex((item) => item.id === id);
      const target = position + change;
      if (position < 0 || target < 0 || target >= current.length) return current;
      const reordered = [...current];
      [reordered[position], reordered[target]] = [reordered[target], reordered[position]];
      return reordered;
    });
  }

  const blocked = saving || coverBusy;
  const left = onBack
    ? { label: "Back", accessibilityLabel: "Back to import source", onPress: onBack, disabled: blocked }
    : initialRecipe
      ? { label: "Cancel", accessibilityLabel: "Cancel editing", disabled: blocked,
        onPress: () => router.dismissTo({ pathname: "/recipes/[id]", params: { id: initialRecipe.id } }) }
      : { label: "Cancel", accessibilityLabel: "Close new recipe", onPress: () => leaveRecipeScreen() };

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
      <SheetHeader title={initialRecipe ? "Edit recipe" : importDraft ? "Review recipe" : "New recipe"} left={left}
        right={{ label: "Save", accessibilityLabel: initialRecipe ? "Save changes" : "Save recipe", onPress: () => void save(),
          busy: saving, disabled: coverBusy || coverSelected }} />
      {error || coverSelected ? <View style={styles.banners}>
        {coverSelected ? <Banner tone="info">Save or discard the selected cover photo before saving recipe changes.</Banner> : null}
        {error ? <Banner>{error}</Banner> : null}
      </View> : null}
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        {importDraft ? <Banner tone="info">Check every field before saving. The imported recipe stays a draft until you save it.</Banner> : null}
        {importNeedsInput ? <Banner tone="info">The video left out some recipe details. Fill in blank fields before saving; no amounts or steps were guessed.</Banner> : null}
        {imageCandidateAvailable ? <Banner tone="info">A source image was found but will not be saved with this recipe.</Banner> : null}

        <FormSection>
          <TextInput accessibilityLabel="Recipe name" editable={!saving} maxLength={200} multiline submitBehavior="blurAndSubmit"
            onChangeText={(value) => { setName(value.replace(/\n/g, " ")); setError(null); }} placeholder="Recipe name"
            placeholderTextColor={placeholderColor} style={styles.nameInput} value={name} />
          <View style={formStyles.divider} />
          <TextInput accessibilityLabel="Recipe description" editable={!saving} maxLength={2000} multiline onChangeText={setDescription}
            placeholder="A short description (optional)" placeholderTextColor={placeholderColor} style={styles.descriptionInput} value={description} />
        </FormSection>

        <FormSection title="Details" hint="Leave servings blank if the recipe makes one full batch.">
          <Field label="Meal type">
            <ChipGroup options={[null, ...mealTypes]} value={mealType} disabled={saving} onChange={setMealType}
              labelFor={(option) => option ? option[0].toUpperCase() + option.slice(1) : "Not set"} />
          </Field>
          <View style={formStyles.row}>
            <Field label="Time (minutes)" style={formStyles.grow}>
              <TextInput accessibilityLabel="Time in minutes" editable={!saving} keyboardType="number-pad" onChangeText={setTime}
                placeholder="Optional" placeholderTextColor={placeholderColor} style={formStyles.input} value={time} />
            </Field>
            <Field label="Servings" style={formStyles.grow}>
              <TextInput accessibilityLabel="Recipe servings" editable={!saving} keyboardType="number-pad"
                onChangeText={(value) => { setServings(value); setError(null); }} placeholder="Optional" placeholderTextColor={placeholderColor}
                style={formStyles.input} value={servings} />
            </Field>
          </View>
        </FormSection>

        {initialRecipe ? <RecipeCoverEditor recipe={initialRecipe} token={session.token}
          onBusyChange={setCoverBusy} onSelectionChange={setCoverSelected} /> : null}

        <FormSection title="Ingredients" hint="Every ingredient needs an amount. The unit is optional.">
          {ingredients.map((item, index) => (
            <View key={item.id} style={styles.ingredientRow}>
              <TextInput accessibilityLabel={`Ingredient ${index + 1} quantity`} editable={!saving} maxLength={100}
                onChangeText={(value) => updateIngredient(item.id, "quantity", value)} placeholder="Qty" placeholderTextColor={placeholderColor}
                style={[formStyles.input, styles.quantity]} value={item.quantity} />
              <TextInput accessibilityLabel={`Ingredient ${index + 1} unit`} autoCapitalize="none" editable={!saving} maxLength={100}
                onChangeText={(value) => updateIngredient(item.id, "unit", value)} placeholder="Unit" placeholderTextColor={placeholderColor}
                style={[formStyles.input, styles.unit]} value={item.unit} />
              <TextInput accessibilityLabel={`Ingredient ${index + 1} name`} editable={!saving} maxLength={200}
                onChangeText={(value) => updateIngredient(item.id, "name", value)} placeholder="Ingredient" placeholderTextColor={placeholderColor}
                style={[formStyles.input, formStyles.grow]} value={item.name} />
              <IconButton icon={{ ios: "minus.circle.fill", android: "remove_circle", web: "remove_circle" }} label={`Remove ingredient ${index + 1}`}
                tone="danger" disabled={saving || ingredients.length <= 1}
                onPress={() => setIngredients((current) => current.filter((row) => row.id !== item.id))} />
            </View>
          ))}
          <AddRowButton label="Add ingredient" disabled={saving || ingredients.length >= 100}
            onPress={() => setIngredients((current) => [...current, emptyIngredient(nextId.current++)])} />
        </FormSection>

        <FormSection title="Steps">
          {steps.map((step, index) => (
            <View key={step.id} style={styles.stepRow}>
              <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
              <TextInput accessibilityLabel={`Step ${index + 1} instructions`} editable={!saving} maxLength={20000} multiline
                onChangeText={(value) => setSteps((current) => current.map((item) => item.id === step.id ? { ...item, text: value } : item))}
                placeholder="Describe this step" placeholderTextColor={placeholderColor} style={[formStyles.input, styles.stepInput]} value={step.text} />
              <View style={styles.stepTools}>
                <IconButton icon={{ ios: "chevron.up", android: "keyboard_arrow_up", web: "keyboard_arrow_up" }} label={`Move step ${index + 1} up`}
                  disabled={saving || index === 0} onPress={() => moveStep(step.id, -1)} />
                <IconButton icon={{ ios: "chevron.down", android: "keyboard_arrow_down", web: "keyboard_arrow_down" }} label={`Move step ${index + 1} down`}
                  disabled={saving || index === steps.length - 1} onPress={() => moveStep(step.id, 1)} />
                <IconButton icon={{ ios: "minus.circle.fill", android: "remove_circle", web: "remove_circle" }} label={`Remove step ${index + 1}`}
                  tone="danger" disabled={saving || steps.length <= 1}
                  onPress={() => setSteps((current) => current.filter((item) => item.id !== step.id))} />
              </View>
            </View>
          ))}
          <AddRowButton label="Add step" disabled={saving || steps.length >= 100}
            onPress={() => setSteps((current) => [...current, { id: nextStepId.current++, text: "" }])} />
        </FormSection>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  banners: { gap: 8, paddingBottom: 8, paddingHorizontal: 16 },
  content: { gap: 20, padding: 16, paddingBottom: 48 },
  nameInput: { color: colors.text, fontFamily: serifFont, fontSize: 24, fontWeight: "700", minHeight: 36, paddingVertical: 0 },
  descriptionInput: { color: colors.text, fontFamily: sansFont, fontSize: 16, lineHeight: 22, minHeight: 44, paddingVertical: 0, textAlignVertical: "top" },
  ingredientRow: { alignItems: "center", flexDirection: "row", gap: 6 },
  quantity: { paddingHorizontal: 8, textAlign: "center", width: 58 },
  unit: { paddingHorizontal: 8, width: 72 },
  stepRow: { alignItems: "flex-start", flexDirection: "row", gap: 8 },
  stepNumber: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 13, height: 26, justifyContent: "center", marginTop: 9, width: 26 },
  stepNumberText: { color: colors.primary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  stepInput: { flex: 1, lineHeight: 22, minHeight: 96, textAlignVertical: "top" },
  stepTools: { alignItems: "center" },
});
