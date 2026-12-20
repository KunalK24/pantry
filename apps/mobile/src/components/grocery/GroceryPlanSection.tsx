import type { GroceryList } from "@pantry/shared/grocery";
import { isRecipeSummaryPage, type RecipeSummary } from "@pantry/shared/recipe";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";

import { ApiError, getJson, peekJson } from "@/api/client";
import LoadingEllipsis from "@/components/grocery/LoadingEllipsis";
import { styles } from "@/components/grocery/styles";
import RecipeCover from "@/components/RecipeCover";
import type { SourceChange } from "@/hooks/grocery/useGroceryList";
import { currentWeekStart, formatDayLabel, isWeeklyPlanResponse, shiftCalendarDate, type WeeklyPlan } from "@/meal-planner/plan";
import { recipeListPath } from "@/recipes/recipe";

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
  const meals = week?.plan?.meals ?? [];
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const plannedCount = list.recipes.filter((recipe) => recipe.source === "WEEKLY_PLAN").length;
  const cannotImport = disabled || meals.length === 0;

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
    Alert.alert("Replace imported week?", "This replaces the planned recipes in this grocery list. Recipes you added separately and manual items will stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Replace", onPress: add },
    ]);
  }

  function removeWeek() {
    Alert.alert("Remove imported plan?", "The planned recipes will leave this grocery list. Manual recipes and items will stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { void onChange({
        key: "plan",
        label: "remove the imported plan",
        apply: (current) => ({ recipes: current.recipes.filter((recipe) => recipe.source === "MANUAL"), importedWeeklyPlanId: null }),
      }); } },
    ]);
  }

  return <View style={styles.buildPageBody}>
    <Text style={styles.panelTitle}>Choose a week</Text>
    <View style={styles.weekPicker}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous week" disabled={disabled} onPress={() => setWeekStart((current) => shiftCalendarDate(current, -7))} style={styles.weekArrow}>
        <Text style={styles.weekArrowText}>‹</Text>
      </Pressable>
      <Text style={styles.weekName}>Week of {weekLabel(weekStart)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={disabled} onPress={() => setWeekStart((current) => shiftCalendarDate(current, 7))} style={styles.weekArrow}>
        <Text style={styles.weekArrowText}>›</Text>
      </Pressable>
    </View>
    {!week ? <ActivityIndicator accessibilityLabel="Loading meals for this week" color="#35644f" /> : null}
    {week?.error ? <Text accessibilityRole="alert" style={styles.error}>{week.error}</Text> : null}
    {week && !week.error && meals.length === 0 ? <Text style={styles.muted}>No meals planned for this week.</Text> : null}
    {meals.length > 0 ? <View style={styles.weekMeals}>
      {Array.from({ length: 7 }, (_, dayOffset) => dayOffset).filter((dayOffset) => meals.some((meal) => meal.dayOffset === dayOffset)).map((dayOffset) => (
        <View key={dayOffset} style={styles.weekDay}>
          <Text style={styles.weekDayTitle}>{formatDayLabel(weekStart, dayOffset)}</Text>
          {meals.filter((meal) => meal.dayOffset === dayOffset).map((meal) => {
            const recipe = recipesById.get(meal.recipeId);
            return <View key={meal.id} style={styles.weekMealCard}>
              {recipe ? <RecipeCover recipe={recipe} token={token} /> : null}
              <View style={styles.flex}>
                <Text style={styles.recipeCardName}>{recipe?.name ?? "Recipe unavailable"}</Text>
                {meal.mealSlot ? <Text style={styles.muted}>{meal.mealSlot[0].toUpperCase() + meal.mealSlot.slice(1)}</Text> : null}
                <Text style={styles.muted}>{meal.plannedServings && recipe?.servings
                  ? `${meal.plannedServings} planned servings from a ${recipe.servings}-serving recipe` : "One full recipe batch"}</Text>
              </View>
            </View>;
          })}
        </View>
      ))}
    </View> : null}
    <Pressable accessibilityRole="button" disabled={cannotImport} onPress={importWeek} style={[styles.fullAction, meals.length === 0 && styles.disabled]}>
      {isSaving ? <LoadingEllipsis light /> : <Text style={styles.actionText}>Add planned meals</Text>}
    </Pressable>
    {list.importedWeeklyPlanId ? <View style={styles.row}>
      <Text style={[styles.muted, styles.flex]}>{plannedCount} planned {plannedCount === 1 ? "meal" : "meals"} in this list</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Remove meal plan" disabled={disabled} onPress={removeWeek} style={styles.removePlanButton}>
        {isSaving ? <LoadingEllipsis /> : <Text style={styles.removeText}>Remove</Text>}
      </Pressable>
    </View> : null}
  </View>;
}
