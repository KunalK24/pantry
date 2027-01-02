import type { GroceryList } from "@pantry/shared/grocery";
import { isRecipeSummaryPage, type RecipeSummary } from "@pantry/shared/recipe";
import { ingredientCountText } from "@pantry/shared/simple-meal";
import { useEffect, useState } from "react";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, getJson, peekJson } from "@/api/client";
import LoadingEllipsis from "@/components/grocery/LoadingEllipsis";
import { styles } from "@/components/grocery/styles";
import RecipeCover from "@/components/RecipeCover";
import type { SourceChange } from "@/hooks/grocery/useGroceryList";
import { currentWeekStart, formatDayLabel, isWeeklyPlanResponse, shiftCalendarDate, type WeeklyPlan } from "@/meal-planner/plan";
import { recipeListPath } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const weekLabel = (weekStart: string) => formatDayLabel(weekStart, 0).replace(/^\w+, /, "");
type LoadedWeek = { weekStart: string; plan: WeeklyPlan | null; error: string | null };

/** Choose a planned week, review its meals, and add them to the list. */
export default function GroceryPlanSection({ list, token, initialWeek, disabled, isSaving, onChange, onImported, onUnauthorized }: {
  list: GroceryList;
  token: string;
  initialWeek?: string;
  disabled: boolean;
  isSaving: boolean;
  onChange: (change: SourceChange) => Promise<boolean>;
  onImported: () => void;
  onUnauthorized: () => void;
}) {
  const [weekStart, setWeekStart] = useState(initialWeek ?? currentWeekStart);
  const [loadedWeek, setLoadedWeek] = useState<LoadedWeek | null>(null);
  const [recipes, setRecipes] = useState<RecipeSummary[]>(() => peekJson(recipeListPath(), isRecipeSummaryPage, token)?.recipes ?? []);
  const week = loadedWeek?.weekStart === weekStart ? loadedWeek : null;
  const meals = [
    ...(week?.plan?.meals ?? []).map((meal) => ({ ...meal, simple: null })),
    ...(week?.plan?.simpleMeals ?? []).map((simple) => ({ id: simple.id, dayOffset: simple.dayOffset, mealSlot: simple.mealSlot, recipeId: null, plannedServings: null, simple })),
  ];
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const cannotImport = disabled || !meals.some((meal) => !meal.simple || meal.simple.ingredients.length > 0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getJson(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse, token),
      getJson(recipeListPath(), isRecipeSummaryPage, token),
    ]).then(([{ plan }, page]) => {
      if (!active) return;
      setRecipes(page.recipes);
      setLoadedWeek({ weekStart, plan, error: null });
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) onUnauthorized();
      else setLoadedWeek({ weekStart, plan: null, error: caught instanceof Error ? caught.message : "Unable to load this week's meals." });
    });
    return () => { active = false; };
  }, [onUnauthorized, token, weekStart]);

  function importWeek() {
    const plan = week?.plan;
    if (!plan || cannotImport) return;
    const add = () => void onChange({
      key: "plan",
      label: "import this meal plan",
      apply: (current) => ({
        recipes: [
          ...current.recipes.filter((recipe) => recipe.source === "MANUAL"),
          ...plan.meals.map((meal) => ({ recipeId: meal.recipeId, source: "WEEKLY_PLAN" as const, plannedServings: meal.plannedServings })),
        ],
        importedWeeklyPlanId: plan.id,
      }),
    }).then((saved) => { if (saved) onImported(); });
    if (!list.importedWeeklyPlanId) { add(); return; }
    Alert.alert("Replace imported week?", "This replaces the planned meals in this grocery list. Recipes you added separately and manual items will stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Replace", onPress: add },
    ]);
  }

  function removeWeek() {
    Alert.alert("Remove imported plan?", "The planned meals will leave this grocery list. Manual recipes and items will stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { void onChange({
        key: "plan",
        label: "remove the imported plan",
        apply: (current) => ({ recipes: current.recipes.filter((recipe) => recipe.source === "MANUAL"), importedWeeklyPlanId: null }),
      }); } },
    ]);
  }

  return <View style={local.body}>
    <View style={local.weekPicker}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous week" disabled={disabled} hitSlop={6}
        onPress={() => setWeekStart((current) => shiftCalendarDate(current, -7))} style={local.weekArrow}>
        <SymbolView name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }} tintColor={colors.primary} size={15} weight="semibold" />
      </Pressable>
      <Text style={local.weekName}>Week of {weekLabel(weekStart)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={disabled} hitSlop={6}
        onPress={() => setWeekStart((current) => shiftCalendarDate(current, 7))} style={local.weekArrow}>
        <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.primary} size={15} weight="semibold" />
      </Pressable>
    </View>
    {!week ? <ActivityIndicator accessibilityLabel="Loading meals for this week" color={colors.primary} /> : null}
    {week?.error ? <Text accessibilityRole="alert" style={styles.error}>{week.error}</Text> : null}
    {week && !week.error && meals.length === 0 ? <Text style={styles.muted}>No meals planned for this week.</Text> : null}
    {Array.from({ length: 7 }, (_, dayOffset) => dayOffset).filter((dayOffset) => meals.some((meal) => meal.dayOffset === dayOffset)).map((dayOffset) => (
      <View key={dayOffset} style={local.day}>
        <Text style={local.dayTitle}>{formatDayLabel(weekStart, dayOffset)}</Text>
        <View style={local.card}>
          {meals.filter((meal) => meal.dayOffset === dayOffset).map((meal, index) => {
            const recipe = meal.simple ? { id: meal.simple.name, name: meal.simple.name, imageUrl: null } : recipesById.get(meal.recipeId);
            const meta = [meal.mealSlot ? meal.mealSlot[0].toUpperCase() + meal.mealSlot.slice(1) : null,
              meal.plannedServings ? `${meal.plannedServings} ${meal.plannedServings === 1 ? "serving" : "servings"}` : null,
              meal.simple?.ingredients.length ? ingredientCountText(meal.simple.ingredients.length) : null].filter(Boolean).join(" · ");
            return <View key={meal.id} style={[local.meal, index > 0 && local.divider]}>
              {recipe ? <RecipeCover recipe={recipe} style={local.cover} token={token} /> : null}
              <View style={styles.flex}>
                <Text numberOfLines={2} style={local.mealName}>{recipe?.name ?? "Recipe unavailable"}</Text>
                {meta ? <Text style={styles.muted}>{meta}</Text> : null}
              </View>
            </View>;
          })}
        </View>
      </View>
    ))}
    <Pressable accessibilityRole="button" disabled={cannotImport} onPress={importWeek} style={[local.add, cannotImport && styles.disabled]}>
      {isSaving ? <LoadingEllipsis light /> : <Text style={local.addText}>{list.importedWeeklyPlanId ? "Replace with these meals" : meals.length ? `Add ${meals.length} ${meals.length === 1 ? "meal" : "meals"} to list` : "Add meals to list"}</Text>}
    </Pressable>
    {list.importedWeeklyPlanId ? <View style={styles.row}>
      <Text style={[styles.muted, styles.flex]}>Your meal plan is on this list</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Remove meal plan from list" disabled={disabled} onPress={removeWeek} style={styles.removePlanButton}>
        {isSaving ? <LoadingEllipsis /> : <Text style={styles.removeText}>Remove</Text>}
      </Pressable>
    </View> : null}
  </View>;
}

const local = StyleSheet.create({
  body: { gap: 14 },
  weekPicker: { alignItems: "center", backgroundColor: "#dfe9da", borderRadius: 24, flexDirection: "row", minHeight: 48, paddingHorizontal: 4 },
  weekArrow: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  weekName: { color: colors.text, flex: 1, fontFamily: serifFont, fontSize: 18, fontWeight: "700", textAlign: "center" },
  day: { gap: 6 },
  dayTitle: { color: colors.label, fontFamily: sansFont, fontSize: 14, fontWeight: "700", paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  meal: { alignItems: "center", flexDirection: "row", gap: 12, padding: 10 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  cover: { borderRadius: 10, height: 48, width: 48 },
  mealName: { color: colors.text, fontFamily: serifFont, fontSize: 16, fontWeight: "700" },
  add: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 26, justifyContent: "center", minHeight: 50 },
  addText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
});
