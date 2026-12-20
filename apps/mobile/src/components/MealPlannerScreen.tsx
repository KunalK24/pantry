import { Link, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, peekJson, putJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import RecipeCover from "@/components/RecipeCover";
import { currentWeekStart, formatDayLabel, isWeeklyPlanResponse, mealSlots, shiftCalendarDate, type MealSlot, type WeeklyPlan } from "@/meal-planner/plan";
import { availabilityNote, isPantryRecipeRecommendationsResponse, isReadyToCook, type PantryRecipeRecommendationsResponse } from "@/recipes/recommendations";
import { filterRecipes, formatMealType, isRecipeList, type RecipeSummary } from "@/recipes/recipe";
import { sansFont, serifFont } from "@/theme/typography";

function formatWeekRange(weekStart: string) {
  const formatDate = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    const suffix = day % 100 >= 11 && day % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][day % 10] ?? "th";
    const monthName = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
    return `${monthName} ${day}${suffix}`;
  };
  return `${formatDate(weekStart)} - ${formatDate(shiftCalendarDate(weekStart, 6))}`;
}

type DraftMeal = { key: string; recipeId: string; dayOffset: number; mealSlot: MealSlot | null; plannedServings: string };
type PickerTarget = { dayOffset: number; mealSlot: MealSlot };

function toDraft(plan: WeeklyPlan | null): DraftMeal[] {
  return (plan?.meals ?? []).map((meal) => ({
    key: meal.id, recipeId: meal.recipeId, dayOffset: meal.dayOffset, mealSlot: meal.mealSlot,
    plannedServings: meal.plannedServings?.toString() ?? "",
  }));
}

/** A recipe whose yield was removed after planning counts as one full batch. */
function hasRemovedYield(meal: DraftMeal, recipes: RecipeSummary[]) {
  const recipe = recipes.find((entry) => entry.id === meal.recipeId);
  return recipe !== undefined && !recipe.servings;
}

function toInput(meals: DraftMeal[], recipes: RecipeSummary[]) {
  return meals.map((meal, index) => ({
    recipeId: meal.recipeId,
    dayOffset: meal.dayOffset,
    position: meals.slice(0, index).filter((previous) => previous.dayOffset === meal.dayOffset).length,
    mealSlot: meal.mealSlot,
    plannedServings: meal.plannedServings.trim() && !hasRemovedYield(meal, recipes) ? Number(meal.plannedServings.trim()) : null,
  }));
}

export default function MealPlannerScreen({ session, selectedRecipeId, planHandoff }: { session: Session; selectedRecipeId?: string; planHandoff?: string }) {
  const navigation = useRouter();
  const { clearSession } = useAuth();
  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const initialPlan = peekJson(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse, session.token);
  const [loadedWeek, setLoadedWeek] = useState<string | null>(() => initialPlan ? weekStart : null);
  const [revision, setRevision] = useState<number | null>(() => initialPlan?.plan?.revision ?? null);
  const [meals, setMeals] = useState<DraftMeal[]>(() => toDraft(initialPlan?.plan ?? null));
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const forceReloadRef = useRef(false);
  const [loading, setLoading] = useState(() => !initialPlan);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const nextKey = useRef(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [planError, setPlanError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [recipes, setRecipes] = useState<RecipeSummary[]>(() => peekJson("/api/recipes", isRecipeList, session.token)?.recipes ?? []);
  const [recipesLoading, setRecipesLoading] = useState(() => !peekJson("/api/recipes", isRecipeList, session.token));
  const [recipesError, setRecipesError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<PantryRecipeRecommendationsResponse | null>(() =>
    peekJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token));
  const [availabilityError, setAvailabilityError] = useState(false);
  const [recipeAttempt, setRecipeAttempt] = useState(0);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [query, setQuery] = useState("");
  const [pickerMealType, setPickerMealType] = useState<RecipeSummary["mealType"]>(null);
  const [duplicateMealKey, setDuplicateMealKey] = useState<string | null>(null);
  const [duplicateDays, setDuplicateDays] = useState<number[]>([]);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  const [localQuickRecipeId, setLocalQuickRecipeId] = useState<string | null>(null);
  const [handledHandoff, setHandledHandoff] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(() => (new Date().getDay() + 6) % 7);
  const [placementNotice, setPlacementNotice] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const incomingHandoff = selectedRecipeId ? planHandoff ?? `recipe:${selectedRecipeId}` : null;
  const hasNewHandoff = incomingHandoff !== null && incomingHandoff !== handledHandoff;
  const quickRecipeId = hasNewHandoff && !dirty ? selectedRecipeId ?? null : localQuickRecipeId;

  function keepCurrentDraft() {
    setHandledHandoff(incomingHandoff);
  }

  function discardDraftForRecipe() {
    dirtyRef.current = false;
    forceReloadRef.current = true;
    setDirty(false);
    setLoading(true);
    setLoadedWeek(null);
    setPlanError(null);
    setSaveError(null);
    setPlacementNotice(null);
    setJustSaved(false);
    setLocalQuickRecipeId(selectedRecipeId ?? null);
    setHandledHandoff(incomingHandoff);
    setLoadAttempt((value) => value + 1);
  }

  function dismissQuickRecipe() {
    setLocalQuickRecipeId(null);
    setHandledHandoff(incomingHandoff);
  }

  useFocusEffect(useCallback(() => {
    void loadAttempt;
    if (dirtyRef.current && !forceReloadRef.current) return;
    const forceReload = forceReloadRef.current;
    forceReloadRef.current = false;
    let active = true;
    const cached = peekJson(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse, session.token);
    setLoading(forceReload || !cached);
    getJson(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse, session.token, forceReload).then(
      ({ plan }) => {
        if (!active) return;
        if (dirtyRef.current && !forceReload) return;
        setMeals(toDraft(plan));
        setRevision(plan?.revision ?? null);
        setLoadedWeek(weekStart);
        setDirty(false);
        dirtyRef.current = false;
        setConflict(false);
        setPlanError(null);
        setSaveError(null);
        setPlacementNotice(null);
        setJustSaved(false);
        setLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setPlanError(caught instanceof Error ? caught.message : "Unable to load this week.");
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, loadAttempt, session.token, weekStart]));

  useEffect(() => {
    let active = true;
    getJson("/api/recipes", isRecipeList, session.token, recipeAttempt > 0).then(
      ({ recipes: loaded }) => {
        if (!active) return;
        setRecipes(loaded);
        setRecipesError(null);
        setRecipesLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setRecipesError(caught instanceof Error ? caught.message : "Unable to load recipes.");
        setRecipesLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, recipeAttempt, session.token]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void getJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token, recipeAttempt > 0).then(
      (result) => {
        if (!active) return;
        setAvailability(result);
        setAvailabilityError(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setAvailabilityError(true);
      },
    );
    return () => { active = false; };
  }, [clearSession, recipeAttempt, session.token]));

  function changeWeek(amount: number) {
    if (savingRef.current) return;
    const next = shiftCalendarDate(weekStart, amount * 7);
    if (dirty) {
      Alert.alert("Discard changes?", "Unsaved meal plan changes will be lost when you change weeks.", [
        { text: "Stay", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: () => switchWeek(next) },
      ]);
    } else {
      switchWeek(next);
    }
  }

  function switchWeek(next: string) {
    if (next === weekStart) return;
    dirtyRef.current = false;
    setDirty(false);
    setLoading(true);
    setLoadedWeek(null);
    setPlanError(null);
    setSaveError(null);
    setPlacementNotice(null);
    setJustSaved(false);
    setPicker(null);
    setDuplicateMealKey(null);
    setSelectedDay(0);
    setWeekStart(next);
  }

  function reloadPlan() {
    if (savingRef.current) return;
    const reload = () => { forceReloadRef.current = true; setLoading(true); setPlanError(null); setLoadAttempt((value) => value + 1); };
    if (dirty) {
      Alert.alert("Reload this week?", "This discards your unsaved changes and loads the latest plan.", [
        { text: "Keep changes", style: "cancel" },
        { text: "Reload", style: "destructive", onPress: reload },
      ]);
    } else {
      reload();
    }
  }

  function addMeal(recipeId: string) {
    if (!picker || savingRef.current || meals.length >= 70) return;
    addMealToSlot(recipeId, picker.dayOffset, picker.mealSlot);
    setPicker(null);
    setQuery("");
    setPickerMealType(null);
  }

  function addMealToSlot(recipeId: string, dayOffset: number, mealSlot: MealSlot) {
    setMeals((current) => [...current, { key: `new-${nextKey.current++}`, recipeId, dayOffset, mealSlot, plannedServings: "" }]);
    setDirty(true);
    dirtyRef.current = true;
    setSaveError(null);
    setJustSaved(false);
    const recipeName = recipes.find((recipe) => recipe.id === recipeId)?.name ?? "Recipe";
    setPlacementNotice(`${recipeName} added to ${mealSlot} on ${formatDayLabel(weekStart, dayOffset)}. Save your plan to keep it.`);
  }

  function openPicker(dayOffset: number, mealSlot: MealSlot) {
    if (quickRecipeId && recipes.some((recipe) => recipe.id === quickRecipeId)) {
      addMealToSlot(quickRecipeId, dayOffset, mealSlot);
      dismissQuickRecipe();
      return;
    }
    setPicker({ dayOffset, mealSlot });
    setQuery("");
    setPickerMealType(null);
  }

  function openDuplicate(key: string) {
    if (savingRef.current || meals.length >= 70) return;
    setDuplicateMealKey(key);
    setDuplicateDays([]);
    setDuplicateError(null);
  }

  function toggleDuplicateDay(dayOffset: number) {
    setDuplicateDays((days) => days.includes(dayOffset) ? days.filter((day) => day !== dayOffset) : [...days, dayOffset].sort());
    setDuplicateError(null);
  }

  function duplicateMeal() {
    const source = meals.find((meal) => meal.key === duplicateMealKey);
    if (!source || savingRef.current || !canEdit) return;
    if (duplicateDays.length === 0) {
      setDuplicateError("Choose at least one other day.");
      return;
    }
    if (meals.length + duplicateDays.length > 70) {
      setDuplicateError(`This week has room for ${70 - meals.length} more ${70 - meals.length === 1 ? "meal" : "meals"}.`);
      return;
    }
    setMeals((current) => [...current, ...duplicateDays.map((dayOffset) => ({ ...source, key: `new-${nextKey.current++}`, dayOffset }))]);
    setDirty(true);
    dirtyRef.current = true;
    setSaveError(null);
    setJustSaved(false);
    setPlacementNotice(`${recipes.find((recipe) => recipe.id === source.recipeId)?.name ?? "Recipe"} copied to ${duplicateDays.length} ${duplicateDays.length === 1 ? "day" : "days"}. Save your plan to keep it.`);
    setDuplicateMealKey(null);
  }

  function removeMeal(key: string) {
    if (savingRef.current) return;
    setMeals((current) => current.filter((meal) => meal.key !== key));
    setDirty(true);
    dirtyRef.current = true;
    setSaveError(null);
    setPlacementNotice(null);
    setJustSaved(false);
  }

  function setMealServings(key: string, value: string) {
    setMeals((current) => current.map((meal) => meal.key === key ? { ...meal, plannedServings: value } : meal));
    setDirty(true);
    dirtyRef.current = true;
    setSaveError(null);
    setJustSaved(false);
  }

  async function save(): Promise<boolean> {
    if (!dirty || loadedWeek !== weekStart || loading || savingRef.current || conflict) return false;
    if (meals.some((meal) => meal.plannedServings.trim() && !hasRemovedYield(meal, recipes) &&
      (!Number.isSafeInteger(Number(meal.plannedServings.trim())) || Number(meal.plannedServings.trim()) < 1 || Number(meal.plannedServings.trim()) > 10_000))) {
      setSaveError("Enter 1–10,000 planned servings, or leave the field blank for a full recipe batch.");
      return false;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await putJson(`/api/weekly-plans/${weekStart}`, {
        meals: toInput(meals, recipes), expectedRevision: revision,
      }, isWeeklyPlanResponse, session.token);
      if (!result.plan) throw new Error("Pantry returned an empty plan after saving.");
      setMeals(toDraft(result.plan));
      setRevision(result.plan.revision);
      setDirty(false);
      dirtyRef.current = false;
      setConflict(false);
      setPlacementNotice(null);
      setJustSaved(true);
      return true;
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 409) {
        setConflict(true);
        setSaveError("This week changed on another device. Your edits are still here. Reload the latest plan before saving again.");
      } else if (caught instanceof ApiError && caught.status === 400) {
        setSaveError(caught.message.toLowerCase().includes("serving")
          ? "Set a serving yield on the recipe before planning individual servings, then reload the plan and try again."
          : "A planned recipe is no longer available. Reload recipes and check this week before saving.");
      } else {
        setSaveError(caught instanceof Error ? caught.message : "Unable to save this week.");
      }
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function confirmLeavePlanner(openDestination: () => void) {
    if (savingRef.current) return;
    if (!dirtyRef.current) {
      openDestination();
      return;
    }
    Alert.alert("Unsaved meal plan", "Save this week's changes before leaving?", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard and leave", style: "destructive", onPress: () => {
        dirtyRef.current = false;
        setDirty(false);
        openDestination();
      } },
      { text: "Save and leave", onPress: () => { void (async () => {
        if (await save()) openDestination();
      })(); } },
    ]);
  }

  function openRecipe(recipeId: string) {
    confirmLeavePlanner(() => navigation.push({ pathname: "/recipes/[id]", params: { id: recipeId } }));
  }

  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const matches = filterRecipes(recipes, query).filter((recipe) => !pickerMealType || recipe.mealType === pickerMealType);
  const duplicateSource = meals.find((meal) => meal.key === duplicateMealKey);
  const quickRecipe = recipes.find((recipe) => recipe.id === quickRecipeId);
  const canEdit = loadedWeek === weekStart && !loading && !saving;
  const selectedDayLabel = formatDayLabel(weekStart, selectedDay);

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.weekControls}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous week" disabled={saving} onPress={() => changeWeek(-1)} style={styles.weekArrow}><Text style={styles.weekArrowText}>‹</Text></Pressable>
          <View style={styles.weekHeading}>
            <Text style={styles.weekLabel}>{formatWeekRange(weekStart)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={saving} onPress={() => changeWeek(1)} style={styles.weekArrow}><Text style={styles.weekArrowText}>›</Text></Pressable>
        </View>
        {quickRecipe ? <View style={styles.quickPlan}>
          <Text style={styles.quickPlanTitle}>Plan {quickRecipe.name}</Text>
          <Text style={styles.muted}>Choose a day, then tap “Plan here” beside a meal. Your recipe is already selected.</Text>
          <Pressable accessibilityRole="button" onPress={dismissQuickRecipe} style={styles.quickPlanDismiss}><Text style={styles.buttonText}>Cancel</Text></Pressable>
        </View> : null}
        {quickRecipeId && recipesLoading ? <Text style={styles.muted}>Loading the recipe you chose…</Text> : null}
        {quickRecipeId && !recipesLoading && !quickRecipe ? <View style={styles.emptyPanel}>
          <Text accessibilityRole="alert" style={styles.error}>{recipesError ? "Could not load your selected recipe." : "That recipe is no longer available. Choose another recipe to plan."}</Text>
          {recipesError ? <Pressable accessibilityRole="button" onPress={() => { setRecipesLoading(true); setRecipeAttempt((value) => value + 1); }} style={styles.smallButton}><Text style={styles.buttonText}>Retry recipe</Text></Pressable> : null}
          <Pressable accessibilityRole="button" onPress={dismissQuickRecipe} style={styles.smallButton}><Text style={styles.buttonText}>Choose another recipe</Text></Pressable>
        </View> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip} accessibilityLabel="Days of the selected week">
          {Array.from({ length: 7 }, (_, dayOffset) => {
            const label = formatDayLabel(weekStart, dayOffset);
            const [weekday, date] = label.split(", ");
            const count = meals.filter((meal) => meal.dayOffset === dayOffset).length;
            return <Pressable key={dayOffset} accessibilityRole="tab" accessibilityLabel={`${label}, ${count} ${count === 1 ? "meal" : "meals"} planned`} accessibilityState={{ selected: selectedDay === dayOffset }}
              onPress={() => setSelectedDay(dayOffset)} style={[styles.dayTab, selectedDay === dayOffset && styles.selectedDayTab]}>
              <Text style={[styles.dayTabName, selectedDay === dayOffset && styles.selectedDayText]}>{weekday.slice(0, 3)}</Text>
              <Text style={[styles.dayTabDate, selectedDay === dayOffset && styles.selectedDayText]}>{date.split(" ")[1]}</Text>
            </Pressable>;
          })}
        </ScrollView>
        {loading ? <ActivityIndicator accessibilityLabel="Loading meal plan" color="#35644f" /> : null}
        {planError ? <Text accessibilityRole="alert" style={styles.error}>{planError}</Text> : null}
        {(planError || conflict) ? <Pressable accessibilityRole="button" onPress={reloadPlan} style={styles.smallButton}><Text style={styles.buttonText}>Reload latest plan</Text></Pressable> : null}
        {loadedWeek === weekStart && meals.length === 0 && !quickRecipe ? <View style={styles.emptyPanel}>
          <Text style={styles.emptyWeek}>Nothing planned yet. Choose a day, then add a recipe to a meal.</Text>
          <Pressable accessibilityRole="button" onPress={() => confirmLeavePlanner(() => navigation.push("/recipes"))} style={styles.smallButton}><Text style={styles.buttonText}>Browse recipes</Text></Pressable>
        </View> : null}
        {placementNotice && dirty ? <Text accessibilityRole="alert" style={styles.placementNotice}>{placementNotice}</Text> : null}
        {loadedWeek === weekStart ? <View style={styles.day}>
          <Text style={styles.dayTitle}>{selectedDayLabel}</Text>
          <Text style={styles.muted}>Planned servings are optional for recipes with a serving yield. Leave blank to use one full recipe batch.</Text>
          {mealSlots.map((slot) => (
            <View key={slot} style={styles.slot}>
              <View style={styles.slotHeading}>
                <Text style={styles.slotTitle}>{slot[0].toUpperCase() + slot.slice(1)}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Add ${slot} on ${selectedDayLabel}`}
                  disabled={!canEdit || meals.length >= 70 || (quickRecipeId !== null && recipesLoading)} onPress={() => openPicker(selectedDay, slot)} style={styles.addButton}>
                  <Text style={styles.slotActionText}>{quickRecipe ? "Plan here" : "Add recipe"}</Text>
                </Pressable>
              </View>
              {meals.filter((meal) => meal.dayOffset === selectedDay && meal.mealSlot === slot).map((meal) => (
                <View key={meal.key} style={styles.mealRow}>
                  {recipesById.get(meal.recipeId) ? <RecipeCover recipe={recipesById.get(meal.recipeId)!} token={session.token} /> : null}
                  <View style={styles.mealInfo}>{recipesById.get(meal.recipeId) ? <Pressable accessibilityRole="link" accessibilityLabel={`Open ${recipesById.get(meal.recipeId)?.name}`}
                    onPress={() => openRecipe(meal.recipeId)} style={styles.mealNameLink}>
                    <Text style={styles.mealName}>{recipesById.get(meal.recipeId)?.name}</Text>
                  </Pressable> : <Text style={[styles.mealName, styles.mealNameLink]}>Recipe no longer available</Text>}
                    {recipesById.get(meal.recipeId)?.servings ? <TextInput accessibilityLabel={`Planned servings for ${recipesById.get(meal.recipeId)?.name ?? "recipe"}`}
                      editable={canEdit} keyboardType="number-pad" onChangeText={(value) => setMealServings(meal.key, value)}
                      placeholder={`${recipesById.get(meal.recipeId)?.servings} servings (full batch)`}
                      style={styles.servingsInput} value={meal.plannedServings} /> : <Text style={styles.muted}>Full recipe batch · add a recipe yield to scale</Text>}
                  </View>
                  <View style={styles.mealActions}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${recipesById.get(meal.recipeId)?.name ?? "recipe"} to other days`}
                      disabled={!canEdit || meals.length >= 70} onPress={() => openDuplicate(meal.key)} style={styles.copyButton}><Text style={styles.copyText}>Copy</Text></Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${recipesById.get(meal.recipeId)?.name ?? "recipe"} from ${slot} on ${selectedDayLabel}`}
                      disabled={!canEdit} onPress={() => removeMeal(meal.key)} style={styles.removeButton}><Text style={styles.removeText}>−</Text></Pressable>
                  </View>
                </View>
              ))}
            </View>
          ))}
          {meals.filter((meal) => meal.dayOffset === selectedDay && meal.mealSlot === null).map((meal) => (
            <View key={meal.key} style={styles.mealRow}>
              {recipesById.get(meal.recipeId) ? <RecipeCover recipe={recipesById.get(meal.recipeId)!} token={session.token} /> : null}
              <View style={styles.mealInfo}>{recipesById.get(meal.recipeId) ? <Pressable accessibilityRole="link" accessibilityLabel={`Open ${recipesById.get(meal.recipeId)?.name}`}
                onPress={() => openRecipe(meal.recipeId)} style={styles.mealNameLink}>
                <Text style={styles.mealName}>{recipesById.get(meal.recipeId)?.name} · Unassigned</Text>
              </Pressable> : <Text style={[styles.mealName, styles.mealNameLink]}>Recipe no longer available · Unassigned</Text>}
                {recipesById.get(meal.recipeId)?.servings ? <TextInput accessibilityLabel={`Planned servings for ${recipesById.get(meal.recipeId)?.name ?? "recipe"}`}
                  editable={canEdit} keyboardType="number-pad" onChangeText={(value) => setMealServings(meal.key, value)}
                  placeholder={`${recipesById.get(meal.recipeId)?.servings} servings (full batch)`}
                  style={styles.servingsInput} value={meal.plannedServings} /> : <Text style={styles.muted}>Full recipe batch · add a recipe yield to scale</Text>}
              </View>
              <View style={styles.mealActions}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${recipesById.get(meal.recipeId)?.name ?? "recipe"} to other days`}
                  disabled={!canEdit || meals.length >= 70} onPress={() => openDuplicate(meal.key)} style={styles.copyButton}><Text style={styles.copyText}>Copy</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${recipesById.get(meal.recipeId)?.name ?? "recipe"} from ${selectedDayLabel}`}
                  disabled={!canEdit} onPress={() => removeMeal(meal.key)} style={styles.removeButton}><Text style={styles.removeText}>−</Text></Pressable>
              </View>
            </View>
          ))}
        </View> : null}
        {!dirty && !justSaved && revision !== null && meals.length > 0 && loadedWeek === weekStart ? (
          <View style={styles.groceryPanel}>
            <Text style={styles.muted}>Build a grocery list from the meals planned for {formatWeekRange(weekStart)}.</Text>
            <Link href={{ pathname: "/grocery-list", params: { weekStart, handoff: String(revision) } }} asChild>
              <Pressable accessibilityRole="button" style={styles.groceryLink}><Text style={styles.groceryLinkText}>Build grocery list for this week →</Text></Pressable>
            </Link>
          </View>
        ) : null}
      </ScrollView>
      {dirty && loadedWeek === weekStart ? <View style={styles.saveBar}>
        {saveError ? <Text accessibilityRole="alert" style={styles.error}>{saveError}</Text> : null}
        <Pressable accessibilityRole="button" disabled={!canEdit || conflict} onPress={() => void save()} style={[styles.save, (!canEdit || conflict) && styles.disabled]}>
          {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.saveText}>Save plan</Text>}
        </Pressable>
      </View> : null}
      {justSaved && !dirty && revision !== null && meals.length > 0 && loadedWeek === weekStart ? <View style={styles.savedBar}>
        <Text accessibilityRole="alert" style={styles.savedTitle}>Meal plan saved for {formatWeekRange(weekStart)}</Text>
        <Link href={{ pathname: "/grocery-list", params: { weekStart, handoff: String(revision) } }} asChild>
          <Pressable accessibilityRole="button" style={styles.groceryLink}><Text style={styles.groceryLinkText}>Build grocery list →</Text></Pressable>
        </Link>
      </View> : null}
      <Modal visible={hasNewHandoff && dirty} transparent animationType="fade" onRequestClose={keepCurrentDraft}>
        <View style={styles.handoffBackdrop}>
          <View accessibilityViewIsModal style={styles.handoffDialog}>
            <Text style={styles.savedTitle}>Unsaved meal plan</Text>
            <Text style={styles.muted}>You have unsaved changes. Keep editing this plan or discard those changes to plan the recipe you selected.</Text>
            <Pressable accessibilityRole="button" onPress={keepCurrentDraft} style={styles.smallButton}><Text style={styles.buttonText}>Keep editing</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={discardDraftForRecipe} style={styles.discardAction}><Text style={styles.discardActionText}>Discard changes and plan recipe</Text></Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={duplicateSource !== undefined} transparent animationType="fade" onRequestClose={() => setDuplicateMealKey(null)}>
        <View style={styles.handoffBackdrop}>
          <View accessibilityViewIsModal style={styles.handoffDialog}>
            <Text style={styles.savedTitle}>Copy to other days</Text>
            <Text style={styles.muted}>Choose days for {recipesById.get(duplicateSource?.recipeId ?? "")?.name ?? "this meal"}. Each copy keeps its meal type.</Text>
            <View style={styles.duplicateDays}>
              {Array.from({ length: 7 }, (_, dayOffset) => {
                if (dayOffset === duplicateSource?.dayOffset) return null;
                const selected = duplicateDays.includes(dayOffset);
                return <Pressable key={dayOffset} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
                  accessibilityLabel={formatDayLabel(weekStart, dayOffset)} onPress={() => toggleDuplicateDay(dayOffset)}
                  style={[styles.duplicateDay, selected && styles.duplicateDaySelected]}>
                  <Text style={selected ? styles.duplicateDaySelectedText : styles.buttonText}>{formatDayLabel(weekStart, dayOffset)}</Text>
                </Pressable>;
              })}
            </View>
            <Text style={styles.muted}>{70 - meals.length} open {70 - meals.length === 1 ? "meal" : "meals"} this week.</Text>
            {duplicateError ? <Text accessibilityRole="alert" style={styles.error}>{duplicateError}</Text> : null}
            <View style={styles.duplicateActions}>
              <Pressable accessibilityRole="button" onPress={() => setDuplicateMealKey(null)} style={styles.smallButton}><Text style={styles.buttonText}>Cancel</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={duplicateDays.length === 0 || !canEdit} onPress={duplicateMeal}
                style={[styles.duplicateConfirm, (duplicateDays.length === 0 || !canEdit) && styles.disabled]}>
                <Text style={styles.saveText}>Copy to {duplicateDays.length} {duplicateDays.length === 1 ? "day" : "days"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={picker !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicker(null)}>
        <SafeAreaView style={styles.pickerScreen}>
          <View style={styles.pickerHeader}>
            <View style={styles.pickerHeading}>
              <Text style={styles.pickerTitle}>Choose a recipe</Text>
              {picker ? <Text style={styles.pickerContext}>{picker.mealSlot[0].toUpperCase() + picker.mealSlot.slice(1)} · {formatDayLabel(weekStart, picker.dayOffset)}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" onPress={() => setPicker(null)} style={styles.closeButton}><Text style={styles.buttonText}>Done</Text></Pressable>
          </View>
          <TextInput accessibilityLabel="Search recipes to plan" onChangeText={setQuery} placeholder="Search recipes" style={styles.search} value={query} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterStrip} accessibilityLabel="Filter recipes by meal type">
            {[null, "breakfast", "lunch", "dinner", "snack", "dessert"].map((type) => {
              const mealType = type as RecipeSummary["mealType"];
              const selected = pickerMealType === mealType;
              return <Pressable key={type ?? "all"} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setPickerMealType(mealType)}
                style={[styles.filterButton, selected && styles.selectedFilterButton]}>
                <Text style={selected ? styles.selectedFilterText : styles.filterText}>{mealType ? formatMealType(mealType) : "All meals"}</Text>
              </Pressable>;
            })}
          </ScrollView>
          {recipesLoading ? <ActivityIndicator color="#35644f" /> : null}
          {recipesError ? <Text accessibilityRole="alert" style={styles.error}>{recipesError}</Text> : null}
          {availabilityError ? <Text accessibilityRole="alert" style={styles.error}>Pantry availability could not be loaded.</Text> : null}
          {recipesError ? <Pressable accessibilityRole="button" onPress={() => { setRecipesLoading(true); setRecipeAttempt((value) => value + 1); }} style={styles.smallButton}><Text style={styles.buttonText}>Retry recipes</Text></Pressable> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.recipeResults}>
            {!recipesLoading && !recipesError && matches.length === 0 ? <Text style={styles.muted}>No recipes match.</Text> : null}
            {!recipesLoading && !recipesError ? matches.slice(0, 30).map((recipe) => {
              const rows = availability?.ingredientAvailabilityByRecipe[recipe.id];
              const needs = rows?.filter((row) => row.status !== "full") ?? [];
              return <Pressable key={recipe.id} accessibilityRole="button" onPress={() => addMeal(recipe.id)} style={styles.recipeChoice}>
                <RecipeCover recipe={recipe} token={session.token} />
                <View style={styles.recipeChoiceBody}>
                  <Text style={styles.mealName}>{recipe.name}</Text>
                  {rows ? <Text style={styles.recipeAvailability}>
                    {isReadyToCook(rows) ? "Ready to cook" : `${rows.filter((row) => row.status === "full").length}/${rows.length} ingredients available`}
                  </Text> : null}
                  {needs.slice(0, 2).map((row) => <Text key={row.index} style={styles.recipeNeed} numberOfLines={1}>{row.name}: {availabilityNote(row)}</Text>)}
                  {needs.length > 2 ? <Text style={styles.recipeNeed}>+{needs.length - 2} more to check</Text> : null}
                </View>
                <Text style={styles.addText}>+</Text>
              </Pressable>;
            }) : null}
            {matches.length > 30 ? <Text style={styles.muted}>Showing 30 recipes. Search to narrow the list.</Text> : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 18, padding: 20, paddingBottom: 40 },
  weekControls: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 10 },
  weekHeading: { alignItems: "center", gap: 2 },
  weekArrow: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  weekArrowText: { color: "#35644f", fontFamily: sansFont, fontSize: 32, lineHeight: 36 },
  smallButton: { alignSelf: "flex-start", borderColor: "#35644f", borderRadius: 9, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9 },
  buttonText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  weekLabel: { color: "#244c38", fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  quickPlan: { backgroundColor: "#edf3e9", borderColor: "#c7d9c7", borderRadius: 12, borderWidth: 1, gap: 6, padding: 14 },
  quickPlanTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 19, fontWeight: "700" },
  quickPlanDismiss: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center" },
  emptyPanel: { alignItems: "flex-start", gap: 10 },
  emptyWeek: { color: "#465a4d", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  placementNotice: { backgroundColor: "#edf3e9", borderRadius: 10, color: "#244c38", fontFamily: sansFont, fontSize: 15, lineHeight: 21, padding: 12 },
  dayStrip: { gap: 8 },
  dayTab: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 1, justifyContent: "center", minHeight: 56, minWidth: 49, paddingHorizontal: 7, paddingVertical: 5 },
  selectedDayTab: { backgroundColor: "#35644f", borderColor: "#35644f" },
  dayTabName: { color: "#526354", fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  dayTabDate: { color: "#244c38", fontFamily: sansFont, fontSize: 20, fontWeight: "700" },
  selectedDayText: { color: "#ffffff" },
  day: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 14, padding: 16 },
  dayTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  slot: { borderTopColor: "#e1e7df", borderTopWidth: 1, gap: 6, paddingTop: 8 },
  slotHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  slotTitle: { color: "#465a4d", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  addButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  slotActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  addText: { color: "#35644f", fontFamily: sansFont, fontSize: 27, lineHeight: 31 },
  mealRow: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 12, justifyContent: "space-between", padding: 12 },
  mealInfo: { flex: 1, gap: 4, minWidth: 100 },
  mealNameLink: { justifyContent: "center", minHeight: 36 },
  mealName: { color: "#244c38", fontFamily: serifFont, fontSize: 19, fontWeight: "700", textDecorationLine: "underline" },
  servingsInput: { borderColor: "#aebfb0", borderRadius: 8, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 14, minHeight: 40, paddingHorizontal: 8 },
  mealActions: { alignItems: "center", flexDirection: "row", gap: 2 },
  copyButton: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 6 },
  copyText: { color: "#35644f", fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  removeButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  removeText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 27, lineHeight: 31 },
  duplicateDays: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  duplicateDay: { borderColor: "#35644f", borderRadius: 9, borderWidth: 1, minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
  duplicateDaySelected: { backgroundColor: "#35644f" },
  duplicateDaySelectedText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  duplicateActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 10 },
  duplicateConfirm: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 9, minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  pickerScreen: { backgroundColor: "#f7f6f1", flex: 1, gap: 12, padding: 20 },
  pickerHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  pickerHeading: { flex: 1, gap: 3 },
  pickerTitle: { color: "#244c38", fontFamily: sansFont, fontSize: 24, fontWeight: "700" },
  pickerContext: { color: "#465a4d", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  closeButton: { justifyContent: "center", minHeight: 44, paddingHorizontal: 10 },
  search: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 46, paddingHorizontal: 12 },
  filterStrip: { gap: 8, paddingVertical: 2 },
  filterButton: { borderColor: "#35644f", borderRadius: 9, borderWidth: 1, minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  selectedFilterButton: { backgroundColor: "#35644f" },
  filterText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  selectedFilterText: { color: "#ffffff", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  recipeResults: { gap: 10, paddingBottom: 40 },
  recipeChoice: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 12, minHeight: 96, padding: 12 },
  recipeChoiceBody: { flex: 1, gap: 3 },
  recipeAvailability: { color: "#35644f", fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  recipeNeed: { color: "#6b5d43", fontFamily: sansFont, fontSize: 12 },
  muted: { color: "#526354", fontFamily: sansFont, fontSize: 14 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  groceryPanel: { alignItems: "flex-start", gap: 10 },
  savedBar: { backgroundColor: "#edf3e9", borderTopColor: "#c7d9c7", borderTopWidth: 1, gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
  savedTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  handoffBackdrop: { alignItems: "center", backgroundColor: "#00000066", flex: 1, justifyContent: "center", padding: 24 },
  handoffDialog: { backgroundColor: "#ffffff", borderRadius: 12, gap: 14, maxWidth: 420, padding: 20, width: "100%" },
  discardAction: { alignItems: "center", minHeight: 44, justifyContent: "center" },
  discardActionText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  groceryLink: { alignSelf: "flex-start", backgroundColor: "#35644f", borderRadius: 9, minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10 },
  groceryLinkText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  saveBar: { backgroundColor: "#f7f6f1", borderTopColor: "#d8e4d9", borderTopWidth: 1, gap: 8, paddingHorizontal: 20, paddingVertical: 12 },
  save: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, minHeight: 48, justifyContent: "center" },
  disabled: { opacity: 0.55 },
  saveText: { color: "#ffffff", fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
});
