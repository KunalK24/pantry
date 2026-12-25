import { isIngredientAvailabilityResponse, type IngredientAvailability, isRecipeDetail, isSafeRecipeId, type RecipeDetail } from "@pantry/shared/recipe";
import { router, Stack, useFocusEffect, useRouter } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, deleteJson, getJson, patchJson, peekJson, postJson, putJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { leaveRecipeScreen } from "@/navigation/back";
import { showActionMenu } from "@/components/actionMenu";
import { colors } from "@/theme/colors";
import CookedMealAction from "@/components/CookedMealAction";
import CookingMode from "@/components/CookingMode";
import RecipeCover from "@/components/RecipeCover";
import { Plank } from "@/components/Shelf";
import { getActiveGroceryListId } from "@/grocery/api";
import { isGroceryListResponse, isGroceryListsResponse, isGroceryPreviewResponse } from "@pantry/shared/grocery";
import { availabilityNote } from "@/recipes/availability";
import { formatMealType } from "@/recipes/recipe";
import { sansFont, serifFont } from "@/theme/typography";

export default function RecipeDetailScreen({ id, session }: { id: string; session: Session }) {
  const navigation = useRouter();
  const insets = useSafeAreaInsets();
  const [scrollY] = useState(() => new Animated.Value(0));
  const { clearSession } = useAuth();
  const recipePath = `/api/recipes/${encodeURIComponent(id)}` as const;
  const [recipe, setRecipe] = useState<RecipeDetail | null>(() => peekJson(recipePath, isRecipeDetail, session.token));
  const [ingredientAvailability, setIngredientAvailability] = useState<IngredientAvailability[] | null>(() =>
    peekJson(`/api/recipe-recommendations/${id}`, isIngredientAvailabilityResponse, session.token)?.ingredients ?? null);
  const [availabilityRecipeId, setAvailabilityRecipeId] = useState(id);
  const [availabilityError, setAvailabilityError] = useState(false);
  const [pantryVersion, setPantryVersion] = useState(0);
  const [loading, setLoading] = useState(() => !peekJson(recipePath, isRecipeDetail, session.token));
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const lastRetryRef = useRef(0);
  const [favoritePending, setFavoritePending] = useState(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const favoritePendingRef = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const [addingToGrocery, setAddingToGrocery] = useState(false);
  const addingToGroceryRef = useRef(false);
  const planningRef = useRef(false);
  const [planning, setPlanning] = useState(false);
  const [cooking, setCooking] = useState(false);
  const invalidId = !isSafeRecipeId(id);

  function planRecipe(recipeId: string) {
    if (planningRef.current) return;
    planningRef.current = true;
    setPlanning(true);
    navigation.dismissTo({ pathname: "/meal-planner", params: { recipeId, handoff: String(Date.now()) } });
    // If navigation is interrupted, let the user retry instead of leaving this action disabled.
    setTimeout(() => { planningRef.current = false; setPlanning(false); }, 1200);
  }

  useFocusEffect(useCallback(() => {
    if (invalidId) return;
    // Changing retryCount starts a new request while this screen stays focused.
    const force = lastRetryRef.current !== retryCount;
    lastRetryRef.current = retryCount;
    let active = true;
    const cached = peekJson(recipePath, isRecipeDetail, session.token);
    setLoading(!cached);
    getJson(recipePath, isRecipeDetail, session.token, force).then(
      (result) => {
        if (!active) return;
        setRecipe(result);
        setError(null);
        setMissing(false);
        setLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 404) setRecipe(null);
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        const notFound = caught instanceof ApiError && caught.status === 404;
        setError(notFound ? "Recipe not found." : caught instanceof Error ? caught.message : "Unable to load this recipe.");
        setMissing(notFound);
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, invalidId, recipePath, retryCount, session.token]));

  useFocusEffect(useCallback(() => {
    if (invalidId) return;
    let active = true;
    void getJson(`/api/recipe-recommendations/${id}`, isIngredientAvailabilityResponse, session.token, pantryVersion > 0).then(
      (result) => {
        if (!active) return;
        setIngredientAvailability(result.ingredients);
        setAvailabilityRecipeId(id);
        setAvailabilityError(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setAvailabilityError(true);
      },
    );
    return () => { active = false; };
    // Changing pantryVersion reloads availability after cooking or undoing.
  }, [clearSession, id, invalidId, pantryVersion, session.token]));

  function retry() {
    setRecipe(null);
    setError(null);
    setLoading(true);
    setRetryCount((current) => current + 1);
    setPantryVersion((current) => current + 1);
  }

  async function toggleFavorite() {
    if (!recipe || favoritePendingRef.current || deletingRef.current) return;
    const previous = recipe;
    const next = !recipe.isFavorite;
    favoritePendingRef.current = true;
    setFavoritePending(true);
    setFavoriteError(null);
    setRecipe((current) => current?.id === previous.id ? { ...current, isFavorite: next } : current);
    try {
      const updated = await patchJson(`/api/recipes/${encodeURIComponent(previous.id)}`,
        { isFavorite: next }, isRecipeDetail, session.token);
      setRecipe(updated);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setRecipe(null);
        setMissing(true);
        setError("Recipe not found.");
      } else {
        setRecipe((current) => current?.id === previous.id ? { ...current, isFavorite: previous.isFavorite } : current);
        setFavoriteError(caught instanceof Error ? caught.message : "Unable to update favorite.");
      }
    } finally {
      favoritePendingRef.current = false;
      setFavoritePending(false);
    }
  }

  async function deleteCurrentRecipe(recipeToDelete: RecipeDetail) {
    if (deletingRef.current || favoritePendingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteJson(`/api/recipes/${encodeURIComponent(recipeToDelete.id)}`, isRecipeDetail, session.token);
      leaveRecipeScreen();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else if (caught instanceof ApiError && caught.status === 404) leaveRecipeScreen();
      else setDeleteError(caught instanceof Error ? caught.message : "Unable to delete this recipe.");
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  function confirmDelete() {
    if (!recipe || deletingRef.current || favoritePendingRef.current) return;
    const recipeToDelete = recipe;
    Alert.alert("Delete recipe?", `Delete ${recipe.name}? This also removes it from meal plans and grocery list recipe selections.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => { void deleteCurrentRecipe(recipeToDelete); } },
    ]);
  }

  async function saveToGroceryList(listId: string) {
    if (!recipe || addingToGroceryRef.current || deletingRef.current) return;
    addingToGroceryRef.current = true;
    setAddingToGrocery(true);
    try {
      const { list } = await getJson(`/api/grocery-lists/${encodeURIComponent(listId)}`, isGroceryListResponse, session.token);
      if (list.recipes.some((entry) => entry.recipeId === recipe.id)) {
        Alert.alert("Already on this list", `${recipe.name} is already included in ${list.name}.`);
        return;
      }
      const preview = await postJson(`/api/grocery-lists/${encodeURIComponent(list.id)}/preview`, {
        recipes: [...list.recipes, { recipeId: recipe.id, source: "MANUAL" as const }],
        selectedPantryItemIds: [...new Set(list.items.flatMap((item) => item.pantryItemId ? [item.pantryItemId] : []))],
        importedWeeklyPlanId: list.importedWeeklyPlanId,
      }, isGroceryPreviewResponse, session.token);
      const saved = await putJson(`/api/grocery-lists/${encodeURIComponent(list.id)}`, {
        ...preview.snapshot, expectedRevision: list.revision,
      }, isGroceryListResponse, session.token);
      Alert.alert("Added to grocery list", `${recipe.name} was added to ${saved.list.name}.`, [
        { text: "OK" },
        { text: "View list", onPress: () => router.push({ pathname: "/grocery-list", params: { listId: saved.list.id } }) },
      ]);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Could not add recipe", caught instanceof ApiError && caught.status === 409
        ? "The grocery list changed. Try again to add this recipe to the latest version."
        : caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      addingToGroceryRef.current = false;
      setAddingToGrocery(false);
    }
  }

  async function addToGroceryList() {
    if (!recipe || addingToGroceryRef.current || deletingRef.current) return;
    addingToGroceryRef.current = true;
    setAddingToGrocery(true);
    try {
      const { lists } = await getJson("/api/grocery-lists", isGroceryListsResponse, session.token);
      if (lists.length === 0) {
        Alert.alert("No grocery list yet", "Create a grocery list before adding this recipe.", [
          { text: "OK" },
          { text: "Open Grocery List", onPress: () => router.push({ pathname: "/grocery-list", params: { recipeId: recipe.id } }) },
        ]);
      } else if (lists.length === 1) {
        addingToGroceryRef.current = false;
        setAddingToGrocery(false);
        await saveToGroceryList(lists[0].id);
      } else {
        const activeId = getActiveGroceryListId();
        const sorted = [...lists].sort((first, second) => first.id === activeId ? -1 : second.id === activeId ? 1 : 0);
        showActionMenu("Add ingredients to which list?", sorted.map((choice) => ({
          label: choice.name, onPress: () => { void saveToGroceryList(choice.id); },
        })));
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Could not load grocery lists", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      addingToGroceryRef.current = false;
      setAddingToGrocery(false);
    }
  }

  function openMenu() {
    if (!recipe || deletingRef.current) return;
    const recipeId = recipe.id;
    showActionMenu(undefined, [
      { label: "Edit recipe", onPress: () => router.push({ pathname: "/recipes/edit/[id]", params: { id: recipeId } }) },
      { label: "Delete recipe", destructive: true, onPress: confirmDelete },
    ]);
  }

  const rows = availabilityRecipeId === id ? ingredientAvailability : null;
  const onHand = rows?.filter((row) => row.status === "full").length ?? 0;
  const busy = favoritePending || deleting;

  if (invalidId || !recipe) {
    return <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.plainBar}>
        <RoundButton icon={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} label="Back" onPress={() => leaveRecipeScreen()} />
      </View>
      {!invalidId && loading ? <ActivityIndicator accessibilityLabel="Loading recipe" color={colors.primary} style={styles.loader} /> : null}
      {(invalidId || error) ? <View style={styles.message}>
        <Text accessibilityRole="alert" style={styles.error}>{invalidId ? "Recipe not found." : error}</Text>
        {!invalidId && !missing ? <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable> : null}
      </View> : null}
    </View>;
  }

  const barOpacity = scrollY.interpolate({ inputRange: [HERO_HEIGHT - 110, HERO_HEIGHT - 50], outputRange: [0, 1], extrapolate: "clamp" });

  return <View style={styles.screen}>
    {/* Cooking mode covers this screen with a light page. */}
    <Stack.Screen options={{ statusBarStyle: cooking ? "dark" : "light" }} />
    <Animated.ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} contentInsetAdjustmentBehavior="never" scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}>
      <RecipeCover recipe={recipe} token={session.token} large style={{ borderRadius: 0, height: HERO_HEIGHT + insets.top, width: "100%" }} />
      {/* Drawn covers already stand on a plank. */}
      {recipe.imageUrl ? <Plank /> : null}
      <View style={styles.sheet}>
        <Text style={styles.eyebrow}>{[formatMealType(recipe.mealType), recipe.timeMinutes ? `${recipe.timeMinutes} min` : null].filter(Boolean).join(" · ") || "Recipe"}</Text>
        <Text accessibilityRole="header" style={styles.title}>{recipe.name}</Text>
        <View style={styles.facts}>
          <Fact icon={{ ios: "person.2", android: "group", web: "group" }} text={recipe.servings ? `${recipe.servings} servings` : "One batch"} />
          {rows ? <Fact icon={{ ios: "basket", android: "shopping_basket", web: "shopping_basket" }}
            text={onHand === rows.length ? "Everything on hand" : `${onHand} of ${rows.length} on hand`} strong={onHand === rows.length} /> : null}
        </View>
        {recipe.description ? <Text style={styles.description}>{recipe.description}</Text> : null}
        {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
        {deleteError ? <Text accessibilityRole="alert" style={styles.error}>{deleteError}</Text> : null}

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Plan this recipe" accessibilityState={{ disabled: planning }} disabled={planning}
            onPress={() => planRecipe(recipe.id)} style={({ pressed }) => [styles.primaryAction, pressed && styles.pressed]}>
            {planning ? <ActivityIndicator color={colors.onPrimary} /> : <>
              <SymbolView name={{ ios: "calendar.badge.plus", android: "event", web: "event" }} size={18} tintColor={colors.onPrimary} />
              <Text style={styles.primaryActionText}>Plan it</Text>
            </>}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Add ingredients to grocery list" accessibilityState={{ disabled: addingToGrocery }}
            disabled={addingToGrocery} onPress={() => void addToGroceryList()} style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}>
            {addingToGrocery ? <ActivityIndicator color={colors.primary} /> : <>
              <SymbolView name={{ ios: "cart.badge.plus", android: "add_shopping_cart", web: "add_shopping_cart" }} size={18} tintColor={colors.primary} />
              <Text style={styles.secondaryActionText}>Add to list</Text>
            </>}
          </Pressable>
        </View>

        <View style={styles.sectionHeading}>
          <Text accessibilityRole="header" style={styles.heading}>Ingredients</Text>
          <Text style={styles.count}>{recipe.ingredients.length}</Text>
        </View>
        {availabilityError ? <Text accessibilityRole="alert" style={styles.error}>Pantry availability could not be loaded.</Text> : null}
        <View style={styles.card}>
          {recipe.ingredients.map((ingredient, index) => {
            const row = rows?.[index] ?? null;
            const amount = [ingredient.quantity, ingredient.unit].filter(Boolean).join(" ");
            return <View key={`${index}-${ingredient.name}`} style={[styles.ingredient, index > 0 && styles.ingredientDivider]}>
              <View accessibilityElementsHidden importantForAccessibility="no" style={[styles.dot, row ? dotStyles[row.status] : styles.dotPending]} />
              <View style={styles.ingredientText}>
                <Text style={styles.ingredientName}>{ingredient.name}</Text>
                {row ? <Text style={[styles.note, noteStyles[row.status]]}>{row.status === "missing" ? "Not in your pantry" : availabilityNote(row)}</Text> : null}
              </View>
              {amount ? <Text style={styles.amount}>{amount}</Text> : null}
            </View>;
          })}
        </View>

        <View style={[styles.sectionHeading, styles.stepsHeading]}>
          <Text accessibilityRole="header" style={[styles.heading, styles.grow]}>Steps</Text>
          {recipe.instructions.length ? <Pressable accessibilityRole="button" accessibilityLabel="Start cooking mode"
            accessibilityHint="Shows one step at a time and keeps the screen on." onPress={() => setCooking(true)}
            style={({ pressed }) => [styles.cookMode, pressed && styles.pressed]}>
            <SymbolView name={{ ios: "play.fill", android: "play_arrow", web: "play_arrow" }} size={11} tintColor={colors.primary} />
            <Text style={styles.cookModeText}>Start cooking</Text>
          </Pressable> : null}
        </View>
        {recipe.instructions.map((step, index) => <View key={index} style={styles.step}>
          <Text style={styles.stepNumber}>{index + 1}</Text>
          <Text style={styles.stepText}>{step}</Text>
        </View>)}

        <View style={styles.cookedCard}>
          <Text style={styles.cookedTitle}>Finished cooking?</Text>
          <Text style={styles.cookedBody}>Take what you used out of your pantry.</Text>
          <CookedMealAction key={recipe.id} recipeId={recipe.id} recipeName={recipe.name} session={session}
            onPantryChange={() => setPantryVersion((current) => current + 1)} />
        </View>
      </View>
    </Animated.ScrollView>
    {cooking ? <CookingMode recipeName={recipe.name} ingredients={recipe.ingredients} steps={recipe.instructions} onClose={() => setCooking(false)} /> : null}
    {/* Keeps the status bar readable over any photo or cover colour. */}
    <View pointerEvents="none" style={[styles.scrim, { height: insets.top + 24 }]} />
    <Animated.View pointerEvents="none" style={[styles.topBar, { height: insets.top + 56, opacity: barOpacity }]}>
      <Text numberOfLines={1} style={[styles.topBarTitle, { top: insets.top + 18 }]}>{recipe.name}</Text>
    </Animated.View>
    <View pointerEvents="box-none" style={[styles.floatingBar, { top: insets.top + 8 }]}>
      <RoundButton icon={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }} label="Back" onPress={() => leaveRecipeScreen()} />
      <View style={styles.floatingRight}>
        <RoundButton icon={{ ios: recipe.isFavorite ? "heart.fill" : "heart", android: recipe.isFavorite ? "favorite" : "favorite_border", web: recipe.isFavorite ? "favorite" : "favorite_border" }}
          label={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"} selected={recipe.isFavorite}
          tint={recipe.isFavorite ? colors.accent : colors.text} disabled={busy} onPress={() => void toggleFavorite()} />
        <RoundButton icon={{ ios: "ellipsis", android: "more_horiz", web: "more_horiz" }} label="More recipe actions"
          busy={deleting} disabled={busy} onPress={openMenu} />
      </View>
    </View>
  </View>;
}

const HERO_HEIGHT = 240;

function RoundButton({ icon, label, onPress, disabled = false, busy = false, selected, tint = colors.text }: {
  icon: SymbolViewProps["name"]; label: string; onPress: () => void; disabled?: boolean; busy?: boolean; selected?: boolean; tint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy, selected }}
    disabled={disabled || busy} hitSlop={4} onPress={onPress} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
    {busy ? <ActivityIndicator color={colors.danger} /> : <SymbolView name={icon} size={18} tintColor={tint} weight="semibold" />}
  </Pressable>;
}

function Fact({ icon, text, strong = false }: { icon: SymbolViewProps["name"]; text: string; strong?: boolean }) {
  return <View style={[styles.fact, strong && styles.factStrong]}>
    <SymbolView name={icon} size={14} tintColor={colors.primary} />
    <Text style={styles.factText}>{text}</Text>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  plainBar: { flexDirection: "row", paddingHorizontal: 16 },
  loader: { marginTop: 40 },
  message: { alignItems: "flex-start", gap: 12, padding: 24 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  retry: { backgroundColor: colors.primarySoft, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
  retryText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  topBar: {
    backgroundColor: colors.primary, left: 0, position: "absolute", right: 0, top: 0,
  },
  scrim: { backgroundImage: "linear-gradient(rgba(20, 32, 25, 0.6), rgba(20, 32, 25, 0))", left: 0, position: "absolute", right: 0, top: 0 },
  topBarTitle: { color: colors.onPrimary, fontFamily: serifFont, fontSize: 17, fontWeight: "700", left: 120, position: "absolute", right: 120, textAlign: "center" },
  floatingBar: { flexDirection: "row", justifyContent: "space-between", left: 16, position: "absolute", right: 16 },
  floatingRight: { flexDirection: "row", gap: 10 },
  round: {
    alignItems: "center", backgroundColor: "rgba(255, 255, 255, 0.94)", borderRadius: 20, height: 40, justifyContent: "center", width: 40,
    shadowColor: "#000000", shadowOffset: { height: 2, width: 0 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 3,
  },
  pressed: { opacity: 0.75 },
  sheet: { backgroundColor: colors.background, gap: 12, paddingHorizontal: 20, paddingTop: 22 },
  eyebrow: { color: colors.accent, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 38, fontWeight: "700", letterSpacing: -1, lineHeight: 42, marginTop: -4 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 14, flexDirection: "row", gap: 6, minHeight: 28, paddingHorizontal: 10 },
  factStrong: { backgroundColor: colors.mustard },
  factText: { color: colors.text, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  description: { color: colors.textMuted, fontFamily: sansFont, fontSize: 16, lineHeight: 24 },
  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  primaryAction: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 24, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  primaryActionText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  secondaryAction: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 24, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  secondaryActionText: { color: colors.primary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  sectionHeading: { alignItems: "baseline", flexDirection: "row", gap: 8, marginTop: 14 },
  heading: { color: colors.text, fontFamily: serifFont, fontSize: 26, fontWeight: "700", letterSpacing: -0.6 },
  stepsHeading: { alignItems: "center", marginBottom: 2 },
  grow: { flex: 1 },
  cookMode: { alignItems: "center", backgroundColor: colors.mustard, borderRadius: 19, flexDirection: "row", gap: 6, minHeight: 38, paddingHorizontal: 16 },
  cookModeText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  count: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  card: { backgroundColor: colors.mustardSoft, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 4 },
  ingredient: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 52, paddingVertical: 10 },
  ingredientDivider: { borderTopColor: "#dccfa9", borderTopWidth: StyleSheet.hairlineWidth },
  ingredientText: { flex: 1, gap: 2 },
  ingredientName: { color: colors.text, fontFamily: sansFont, fontSize: 16, lineHeight: 21 },
  amount: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, fontWeight: "600", maxWidth: "40%", textAlign: "right" },
  note: { fontFamily: sansFont, fontSize: 13, lineHeight: 17 },
  dot: { borderRadius: 4, height: 8, width: 8 },
  dotPending: { backgroundColor: "#dccfa9" },
  step: { flexDirection: "row", gap: 8, paddingBottom: 6 },
  // Wide enough for "10" so step text lines up.
  stepNumber: { color: colors.accent, fontFamily: serifFont, fontSize: 24, fontWeight: "700", lineHeight: 28, minWidth: 34 },
  stepText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, lineHeight: 25 },
  cookedCard: { backgroundColor: colors.sage, borderRadius: 24, gap: 6, marginTop: 18, padding: 18 },
  cookedTitle: { color: colors.text, fontFamily: serifFont, fontSize: 22, letterSpacing: -0.4, fontWeight: "700" },
  cookedBody: { color: "#425347", fontFamily: sansFont, fontSize: 15, lineHeight: 21, marginBottom: 6 },
});

const dotStyles = StyleSheet.create({
  full: { backgroundColor: colors.primary },
  partial: { backgroundColor: colors.warning },
  missing: { backgroundColor: colors.danger },
  unknown: { backgroundColor: colors.textMuted },
});

const noteStyles = StyleSheet.create({
  full: { color: colors.primary },
  partial: { color: colors.warning },
  missing: { color: colors.danger },
  unknown: { color: colors.textMuted },
});
