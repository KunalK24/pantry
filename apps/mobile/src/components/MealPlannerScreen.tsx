import { isRecipeSummaryPage, type RecipeSummary } from "@pantry/shared/recipe";
import { newSimpleMealId, type SimpleMealText } from "@pantry/shared/simple-meal";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ApiError, getJson, peekJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import PlannedMealRow from "@/components/planner/PlannedMealRow";
import PlannerRecipePicker from "@/components/planner/PlannerRecipePicker";
import { SimpleMealSheet } from "@/components/planner/SimpleMealForm";
import PlannerWeekBar, { weekRange } from "@/components/planner/PlannerWeekBar";
import ScreenHeader from "@/components/ScreenHeader";
import { Banner } from "@/components/ui/form";
import { FilterChip, FilterGroup, FilterSheet } from "@/components/ui/filters";
import { MAX_WEEK_MEALS, useAutosavedWeek, type DraftMeal } from "@/hooks/useAutosavedWeek";
import { currentWeekStart, formatDayLabel, mealSlots, shiftCalendarDate, type MealSlot } from "@/meal-planner/plan";
import { recipeListPath } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const slotName = (slot: MealSlot) => slot[0].toUpperCase() + slot.slice(1);
const shortDay = (weekStart: string, day: number) => formatDayLabel(weekStart, day).replace(/^(\w{3})\w*, \w+ (\d+)$/, "$1 $2");

/** `dayRequest` is "<day offset>:<nonce>": it opens that day of the current week, for links such as Home's "Plan". */
export default function MealPlannerScreen({ session, selectedRecipeId, planHandoff, dayRequest }: {
  session: Session; selectedRecipeId?: string; planHandoff?: string; dayRequest?: string;
}) {
  const navigation = useRouter();
  const { clearSession } = useAuth();
  const tabBarSpace = useTabBarSpace();
  const { token } = session;
  const [recipes, setRecipes] = useState<RecipeSummary[]>(() => peekJson(recipeListPath(), isRecipeSummaryPage, token)?.recipes ?? []);
  const [recipesLoading, setRecipesLoading] = useState(() => !peekJson(recipeListPath(), isRecipeSummaryPage, token));
  const week = useAutosavedWeek({ token, recipes, onUnauthorized: clearSession });
  const { weekStart, meals, status } = week;
  const todayOffset = (new Date().getDay() + 6) % 7;
  const isThisWeek = weekStart === currentWeekStart();
  const [selectedDay, setSelectedDay] = useState(todayOffset);
  const [picker, setPicker] = useState<{ dayOffset: number; slot: MealSlot } | null>(null);
  const [copyKey, setCopyKey] = useState<string | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [copyDays, setCopyDays] = useState<number[]>([]);
  const keyCounter = useRef(0);

  // A recipe sent from its own page ("Plan it"): the next Add places it straight away.
  const incomingHandoff = selectedRecipeId ? planHandoff ?? `recipe:${selectedRecipeId}` : null;
  const [handledHandoff, setHandledHandoff] = useState<string | null>(null);
  const [quickRecipeId, setQuickRecipeId] = useState<string | null>(null);
  if (incomingHandoff !== null && incomingHandoff !== handledHandoff) {
    setHandledHandoff(incomingHandoff);
    setQuickRecipeId(selectedRecipeId ?? null);
  }

  // A link to a day of this week, handled while rendering so the right day shows on the first frame.
  const [handledDayRequest, setHandledDayRequest] = useState<string | null>(null);
  if (dayRequest && dayRequest !== handledDayRequest) {
    setHandledDayRequest(dayRequest);
    if (!isThisWeek && !week.hasUnsaved) week.showWeek(currentWeekStart());
    const day = Number(dayRequest.split(":")[0]);
    if (Number.isInteger(day) && day >= 0 && day <= 6) setSelectedDay(day);
  }

  useEffect(() => {
    let active = true;
    getJson(recipeListPath(), isRecipeSummaryPage, token).then(({ recipes: loaded }) => {
      if (!active) return;
      setRecipes(loaded);
      setRecipesLoading(false);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      setRecipesLoading(false);
    });
    return () => { active = false; };
  }, [clearSession, token]);

  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const quickRecipe = quickRecipeId ? recipesById.get(quickRecipeId) : undefined;
  const canEdit = week.isReady && status !== "conflict";
  const isFull = meals.length >= MAX_WEEK_MEALS;
  const counts = Array.from({ length: 7 }, (_, day) => meals.filter((meal) => meal.dayOffset === day).length);
  const dayMeals = meals.filter((meal) => meal.dayOffset === selectedDay);
  const editing = meals.find((meal) => meal.key === editKey);
  const canShop = meals.some((meal) => meal.recipeId !== null || meal.simple.ingredients.length > 0);
  const copySource = meals.find((meal) => meal.key === copyKey);

  async function changeWeek(next: string) {
    if (await week.flush()) {
      week.showWeek(next);
      setSelectedDay(next === currentWeekStart() ? todayOffset : 0);
      return;
    }
    Alert.alert("This week isn’t saved", "Your latest changes couldn’t be saved. Stay to try again, or discard them.", [
      { text: "Stay", style: "cancel" },
      { text: "Discard changes", style: "destructive", onPress: () => { week.load(next); setSelectedDay(0); } },
    ]);
  }

  const mealName = (meal: DraftMeal | undefined) => meal?.simple?.name ?? (meal?.recipeId ? recipesById.get(meal.recipeId)?.name : undefined);

  function addSimpleMeal(simple: SimpleMealText, dayOffset: number, slot: MealSlot) {
    if (!canEdit) return;
    if (isFull) { Alert.alert("This week is full", `A week can hold up to ${MAX_WEEK_MEALS} meals.`); return; }
    week.change((current) => [...current, { key: newSimpleMealId(), recipeId: null, simple, dayOffset, mealSlot: slot, plannedServings: null, cookedMealId: null }]);
  }

  function addMeal(recipe: RecipeSummary, dayOffset: number, slot: MealSlot) {
    if (!canEdit) return;
    if (isFull) { Alert.alert("This week is full", `A week can hold up to ${MAX_WEEK_MEALS} meals.`); return; }
    // The picker can show a recipe saved after this screen loaded.
    if (!recipesById.has(recipe.id)) setRecipes((current) => [...current, recipe]);
    week.change((current) => [...current, {
      key: `new-${keyCounter.current++}`, recipeId: recipe.id, dayOffset, mealSlot: slot, plannedServings: null, cookedMealId: null,
    }]);
  }

  function onAdd(slot: MealSlot) {
    if (quickRecipe) {
      addMeal(quickRecipe, selectedDay, slot);
      setQuickRecipeId(null);
      return;
    }
    setPicker({ dayOffset: selectedDay, slot });
  }

  function openRecipe(recipeId: string) {
    void week.flush();
    navigation.push({ pathname: "/recipes/[id]", params: { id: recipeId } });
  }

  function showMealMenu(meal: DraftMeal) {
    const { recipeId } = meal;
    showActionMenu({ tone: "planner", title: mealName(meal) ?? "Planned meal", subtitle: formatDayLabel(weekStart, meal.dayOffset), options: [
      ...(meal.simple ? [{ label: "Edit", icon: { ios: "pencil", android: "edit", web: "edit" } as const, onPress: () => setEditKey(meal.key) }] : []),
      ...(recipeId && recipesById.has(recipeId) ? [{ label: "Open recipe", icon: { ios: "book", android: "menu_book", web: "menu_book" } as const, onPress: () => openRecipe(recipeId) }] : []),
      ...(isFull ? [] : [{ label: "Copy to other days", icon: { ios: "calendar.badge.plus", android: "event", web: "event" } as const, onPress: () => { setCopyKey(meal.key); setCopyDays([]); } }]),
      { label: "Remove", icon: { ios: "trash", android: "delete", web: "delete" }, destructive: true, onPress: () => week.change((current) => current.filter((entry) => entry.key !== meal.key)) },
    ] });
  }

  function copyMeal() {
    if (!copySource || copyDays.length === 0) return;
    if (meals.length + copyDays.length > MAX_WEEK_MEALS) {
      Alert.alert("Not enough room", `This week has room for ${MAX_WEEK_MEALS - meals.length} more.`);
      return;
    }
    week.change((current) => [...current, ...copyDays.map((dayOffset) => ({
      ...copySource, key: copySource.simple ? newSimpleMealId() : `new-${keyCounter.current++}`, dayOffset, cookedMealId: null,
    }))]);
    setCopyKey(null);
  }

  async function shopForWeek() {
    if (!(await week.flush())) return;
    navigation.push({ pathname: "/grocery-list", params: { weekStart, handoff: String(week.revision ?? 0) } });
  }

  const renderMeals = (list: DraftMeal[]) => list.map((meal, index) => <PlannedMealRow key={meal.key} first={index === 0}
    recipe={meal.recipeId ? recipesById.get(meal.recipeId) : undefined} simple={meal.simple} plannedServings={meal.plannedServings} cooked={meal.cookedMealId !== null}
    disabled={!canEdit} token={token} onOpen={() => { if (meal.recipeId) openRecipe(meal.recipeId); else setEditKey(meal.key); }} onMore={() => showMealMenu(meal)}
    onServings={(servings) => week.change((current) => current.map((entry) => entry.key === meal.key ? { ...entry, plannedServings: servings } : entry), 700)} />);

  const statusText = status === "saving" || status === "pending" ? "Saving…" : status === "saved" ? "Saved" : null;
  const unassigned = dayMeals.filter((meal) => meal.mealSlot === null);

  return <View style={styles.screen}>
    <ScreenHeader tone="planner" foods={["pot", "milk"]} title="Planner">
      <PlannerWeekBar weekStart={weekStart} isThisWeek={isThisWeek} todayOffset={todayOffset} selectedDay={selectedDay} counts={counts}
        disabled={status === "saving"} onSelectDay={setSelectedDay}
        onChangeWeek={(amount) => void changeWeek(shiftCalendarDate(weekStart, amount * 7))}
        onThisWeek={() => void changeWeek(currentWeekStart())} />
      {quickRecipeId ? <View style={styles.quick}>
        <SymbolView name={{ ios: "calendar.badge.plus", android: "event", web: "event" }} tintColor={colors.primary} size={20} />
        <View style={styles.grow}>
          <Text style={styles.quickTitle}>{quickRecipe ? `Plan ${quickRecipe.name}` : recipesLoading ? "Loading your recipe…" : "That recipe isn’t available"}</Text>
          {quickRecipe ? <Text style={styles.muted}>Pick a day, then tap “Plan here” on a meal.</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Stop planning this recipe" hitSlop={8} onPress={() => setQuickRecipeId(null)}>
          <Text style={styles.link}>Cancel</Text>
        </Pressable>
      </View> : null}
    </ScreenHeader>
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}>

      {week.loadError ? <View style={styles.notice}>
        <Banner>{week.loadError}</Banner>
        <Pressable accessibilityRole="button" onPress={() => week.load(weekStart)}><Text style={styles.link}>Try again</Text></Pressable>
      </View> : null}
      {week.saveError ? <View style={styles.notice}>
        <Banner>{week.saveError}</Banner>
        <Pressable accessibilityRole="button" onPress={status === "conflict" ? () => week.load(weekStart) : week.retry}>
          <Text style={styles.link}>{status === "conflict" ? "Load latest plan" : "Try again"}</Text>
        </Pressable>
      </View> : null}

      <View style={styles.dayHeader}>
        <Text accessibilityRole="header" style={styles.dayTitle}>{formatDayLabel(weekStart, selectedDay)}</Text>
        {statusText ? <Text accessibilityLiveRegion="polite" style={styles.status}>{statusText}</Text> : null}
      </View>

      {!week.isReady ? <ActivityIndicator accessibilityLabel="Loading meal plan" color={colors.primary} /> : <>
        {mealSlots.map((slot) => {
          const slotMeals = dayMeals.filter((meal) => meal.mealSlot === slot);
          return <View key={slot} style={styles.slot}>
            <Text style={styles.slotTitle}>{slotName(slot)}</Text>
            <View style={styles.card}>
              {renderMeals(slotMeals)}
              <Pressable accessibilityRole="button" accessibilityLabel={`${quickRecipe ? `Plan ${quickRecipe.name} for` : "Add"} ${slot} on ${formatDayLabel(weekStart, selectedDay)}`}
                disabled={!canEdit || (quickRecipeId !== null && !quickRecipe)} onPress={() => onAdd(slot)}
                style={({ pressed }) => [styles.addRow, slotMeals.length > 0 && styles.divider, pressed && styles.pressed, !canEdit && styles.dimmed]}>
                <SymbolView name={{ ios: "plus.circle.fill", android: "add_circle", web: "add_circle" }} tintColor={quickRecipe ? colors.accent : colors.primary} size={18} />
                <Text style={[styles.addText, quickRecipe && styles.planHere]}>{quickRecipe ? "Plan here" : slotMeals.length ? "Add another" : "Add a meal"}</Text>
              </Pressable>
            </View>
          </View>;
        })}
        {unassigned.length ? <View style={styles.slot}>
          <Text style={styles.slotTitle}>Other</Text>
          <View style={styles.card}>{renderMeals(unassigned)}</View>
        </View> : null}

        {canShop ? <View style={styles.shop}>
          <View style={styles.grow}>
            <Text style={styles.shopTitle}>Shop for this week</Text>
            <Text style={styles.muted}>{meals.length} {meals.length === 1 ? "meal" : "meals"} planned for {weekRange(weekStart)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Add this week's meals to a grocery list" disabled={status === "conflict"}
            onPress={() => void shopForWeek()} style={({ pressed }) => [styles.shopButton, pressed && styles.pressed]}>
            <Text style={styles.shopButtonText}>Add to list</Text>
          </Pressable>
        </View> : null}
      </>}
    </ScrollView>

    <PlannerRecipePicker visible={picker !== null} title={picker ? `Add ${picker.slot === "snacks" ? "a snack" : picker.slot}` : "Add a meal"}
      context={picker ? formatDayLabel(weekStart, picker.dayOffset) : ""} token={token} onUnauthorized={clearSession}
      onPick={(recipe) => { if (picker) addMeal(recipe, picker.dayOffset, picker.slot); }} onAddSimple={(meal) => { if (picker) addSimpleMeal(meal, picker.dayOffset, picker.slot); }} onClose={() => setPicker(null)} />

    {editing?.simple ? <SimpleMealSheet context={formatDayLabel(weekStart, editing.dayOffset)} meal={editing.simple} onClose={() => setEditKey(null)}
      onSave={(simple) => {
        week.change((current) => current.map((entry) => entry.key === editing.key && entry.recipeId === null ? { ...entry, simple } : entry));
        setEditKey(null);
      }} /> : null}

    <FilterSheet tone="planner" visible={copySource !== undefined} title="Copy to other days" resetLabel="Clear"
      applyLabel={copyDays.length ? `Copy to ${copyDays.length} ${copyDays.length === 1 ? "day" : "days"}` : "Choose days"}
      applyDisabled={copyDays.length === 0} onApply={copyMeal} onReset={() => setCopyDays([])} onClose={() => setCopyKey(null)}>
      <Text style={styles.muted}>{copySource?.simple ? `${copySource.simple.name} stays the same on each day.` : `${mealName(copySource) ?? "This meal"} keeps its meal and servings on each day.`}</Text>
      <FilterGroup label={weekRange(weekStart)}>
        {Array.from({ length: 7 }, (_, day) => day).filter((day) => day !== copySource?.dayOffset).map((day) =>
          <FilterChip key={day} tone="planner" label={shortDay(weekStart, day)} selected={copyDays.includes(day)}
            onPress={() => setCopyDays((days) => days.includes(day) ? days.filter((entry) => entry !== day) : [...days, day].sort())} />)}
      </FilterGroup>
    </FilterSheet>
  </View>;
}

const card = {
  backgroundColor: colors.surface, borderRadius: 20, overflow: "hidden",
  shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
} as const;

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 16 },
  grow: { flex: 1, gap: 2 },
  muted: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  link: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  pressed: { opacity: 0.6 },
  dimmed: { opacity: 0.5 },
  notice: { gap: 8 },
  quick: { alignItems: "center", backgroundColor: colors.warningSoft, borderRadius: 20, flexDirection: "row", gap: 12, padding: 14 },
  quickTitle: { color: colors.text, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  dayHeader: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  dayTitle: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  status: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  slot: { gap: 6 },
  slotTitle: { color: colors.plum, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  card,
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  addRow: { alignItems: "center", flexDirection: "row", gap: 10, minHeight: 46, paddingHorizontal: 14 },
  addText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  planHere: { color: colors.accent },
  shop: { alignItems: "center", backgroundColor: colors.sage, borderRadius: 24, flexDirection: "row", gap: 12, marginTop: 4, padding: 16 },
  shopTitle: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "700" },
  shopButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 14 },
  shopButtonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
});
