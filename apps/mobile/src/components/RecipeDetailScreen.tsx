import { Link, router, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, deleteJson, getJson, patchJson, peekJson, postJson, putJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { getActiveGroceryListId } from "@/components/GroceryListScreen";
import CookedMealAction from "@/components/CookedMealAction";
import RecipeCover from "@/components/RecipeCover";
import { isGroceryListResponse, isGroceryListsResponse, isGroceryPreviewResponse } from "@/grocery/list";
import { availabilityNote, isPantryRecipeRecommendationsResponse, type IngredientAvailability } from "@/recipes/recommendations";
import { formatMealType, isRecipeDetail, isSafeRecipeId, type RecipeDetail } from "@/recipes/recipe";
import { sansFont, serifFont } from "@/theme/typography";

export default function RecipeDetailScreen({ id, session }: { id: string; session: Session }) {
  const navigation = useRouter();
  const { clearSession } = useAuth();
  const recipePath = `/api/recipes/${encodeURIComponent(id)}` as const;
  const [recipe, setRecipe] = useState<RecipeDetail | null>(() => peekJson(recipePath, isRecipeDetail, session.token));
  const [ingredientAvailability, setIngredientAvailability] = useState<IngredientAvailability[] | null>(() =>
    peekJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token)?.ingredientAvailabilityByRecipe[id] ?? null);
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
  const [coverVersion, setCoverVersion] = useState(0);
  const [addingToGrocery, setAddingToGrocery] = useState(false);
  const [groceryChoices, setGroceryChoices] = useState<{ id: string; name: string }[] | null>(null);
  const addingToGroceryRef = useRef(false);
  const planningRef = useRef(false);
  const [planning, setPlanning] = useState(false);
  const invalidId = !isSafeRecipeId(id);

  function planRecipe(recipeId: string) {
    if (planningRef.current) return;
    planningRef.current = true;
    setPlanning(true);
    navigation.dismissTo({ pathname: "/recipes", params: { planRecipeId: recipeId, planHandoff: String(Date.now()) } });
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
        if (!cached || force) setCoverVersion((current) => current + 1);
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
    void getJson("/api/recipe-recommendations", isPantryRecipeRecommendationsResponse, session.token, pantryVersion > 0).then(
      (result) => {
        if (!active) return;
        setIngredientAvailability(result.ingredientAvailabilityByRecipe[id] ?? null);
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
      router.dismissTo("/recipes");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else if (caught instanceof ApiError && caught.status === 404) router.dismissTo("/recipes");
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
      setGroceryChoices(null);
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
        setGroceryChoices(null);
        addingToGroceryRef.current = false;
        setAddingToGrocery(false);
        await saveToGroceryList(lists[0].id);
      } else {
        const activeId = getActiveGroceryListId();
        setGroceryChoices([...lists].sort((first, second) =>
          first.id === activeId ? -1 : second.id === activeId ? 1 : 0));
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Could not load grocery lists", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      addingToGroceryRef.current = false;
      setAddingToGrocery(false);
    }
  }

  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close recipe" onPress={() => navigation.dismissTo("/recipes")} style={styles.back}>
        <Text style={styles.backText}>Done</Text>
      </Pressable>
      {!invalidId && loading && !recipe ? <ActivityIndicator accessibilityLabel="Loading recipe" color="#35644f" style={styles.loader} /> : null}
      {(invalidId || error) ? <View style={styles.message}>
        <Text accessibilityRole="alert" style={styles.error}>{invalidId ? "Recipe not found." : error}</Text>
        {!invalidId && !missing ? <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable> : null}
      </View> : null}
      {!invalidId && recipe ? <View style={styles.body}>
        <Text style={styles.title}>{recipe.name}</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.meta}>{[
            formatMealType(recipe.mealType),
            recipe.timeMinutes ? `${recipe.timeMinutes} min` : null,
            recipe.servings ? `${recipe.servings} servings` : "One recipe batch",
          ].filter(Boolean).join(" · ")}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"}
              accessibilityState={{ selected: recipe.isFavorite, disabled: favoritePending || deleting }}
              disabled={favoritePending || deleting} onPress={() => void toggleFavorite()} style={styles.actionButton}>
              <SymbolView name={{ ios: recipe.isFavorite ? "heart.fill" : "heart", android: recipe.isFavorite ? "favorite" : "favorite_border", web: recipe.isFavorite ? "favorite" : "favorite_border" }}
                tintColor={recipe.isFavorite ? "#a8513a" : "#35644f"} size={22} />
            </Pressable>
            <Link href={{ pathname: "/recipes/edit/[id]", params: { id: recipe.id } }} asChild>
              <Pressable accessibilityRole="button" accessibilityLabel="Edit recipe" disabled={favoritePending || deleting} style={styles.actionButton}>
                <SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} tintColor="#35644f" size={22} />
              </Pressable>
            </Link>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete recipe" disabled={favoritePending || deleting}
              onPress={confirmDelete} style={styles.actionButton}>
              {deleting ? <ActivityIndicator color="#a12f2f" /> :
                <SymbolView name={{ ios: "trash", android: "delete", web: "delete" }} tintColor="#a12f2f" size={22} />}
            </Pressable>
          </View>
        </View>
        {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
        {deleteError ? <Text accessibilityRole="alert" style={styles.error}>{deleteError}</Text> : null}
        <View style={styles.useRecipeActions}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: planning }} disabled={planning}
            onPress={() => planRecipe(recipe.id)} style={styles.planAction}>
            {planning ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.planActionText}>Plan this recipe</Text>}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: addingToGrocery }} disabled={addingToGrocery}
            onPress={() => void addToGroceryList()} style={[styles.groceryAction, addingToGrocery && styles.disabledAction]}>
            {addingToGrocery ? <ActivityIndicator color="#35644f" /> : <Text style={styles.groceryActionText}>Add ingredients to Grocery List</Text>}
          </Pressable>
        </View>
        {groceryChoices ? <View style={styles.groceryChoices}>
          <Text style={styles.groceryChoicesTitle}>Choose a grocery list</Text>
          {groceryChoices.map((choice) => <Pressable accessibilityRole="button" accessibilityState={{ disabled: addingToGrocery }}
            disabled={addingToGrocery} key={choice.id} onPress={() => void saveToGroceryList(choice.id)} style={styles.groceryChoice}>
            <Text style={styles.groceryChoiceText}>{choice.name}</Text>
          </Pressable>)}
          <Pressable accessibilityRole="button" disabled={addingToGrocery} onPress={() => setGroceryChoices(null)} style={styles.groceryCancel}>
            <Text style={styles.groceryCancelText}>Cancel</Text>
          </Pressable>
        </View> : null}
        <RecipeCover recipe={recipe} token={session.token} large refreshKey={coverVersion} />
        {recipe.description ? <Text style={styles.description}>{recipe.description}</Text> : null}
        <Text style={styles.heading}>Ingredients</Text>
        {availabilityError ? <Text accessibilityRole="alert" style={styles.error}>Pantry availability could not be loaded.</Text> : null}
        {recipe.ingredients.map((ingredient, index) => {
          const row = availabilityRecipeId === id ? ingredientAvailability?.[index] : null;
          return <View key={`${index}-${ingredient.name}`} style={styles.ingredientRow}>
            <Text style={styles.line}>• {[ingredient.quantity, ingredient.unit, ingredient.name].filter(Boolean).join(" ")}</Text>
            {row ? <Text style={[styles.availability, row.status === "partial" && styles.partial, row.status === "missing" && styles.missing, row.status === "unknown" && styles.unknown]}>
              {availabilityNote(row)}
            </Text> : null}
          </View>;
        })}
        <Text style={styles.heading}>Instructions</Text>
        {recipe.instructions.map((step, index) => <Text key={index} style={styles.line}>{index + 1}. {step}</Text>)}
        <View style={styles.cooked}>
          <Text style={styles.description}>Finished cooking? Take what you used out of your pantry.</Text>
          <CookedMealAction key={recipe.id} recipeId={recipe.id} recipeName={recipe.name} session={session}
            onPantryChange={() => setPantryVersion((current) => current + 1)} />
        </View>
      </View> : null}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, gap: 14, padding: 24 },
  back: { alignSelf: "flex-start", paddingVertical: 6 },
  backText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  loader: { marginTop: 24 },
  message: { alignItems: "flex-start", gap: 12 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 16, lineHeight: 22 },
  retry: { borderColor: "#35644f", borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  retryText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  body: { gap: 12 },
  title: { color: "#244c38", fontFamily: serifFont, fontSize: 30, fontWeight: "700" },
  summaryRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  actions: { flexDirection: "row", gap: 8 },
  actionButton: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 10, borderWidth: 1, height: 44, justifyContent: "center", width: 44 },
  useRecipeActions: { gap: 8 },
  planAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 48, paddingHorizontal: 14 },
  planActionText: { color: "#ffffff", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  groceryAction: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#35644f", borderRadius: 10, borderWidth: 1, justifyContent: "center", minHeight: 48, paddingHorizontal: 14 },
  groceryActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  groceryChoices: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, gap: 8, padding: 14 },
  groceryChoicesTitle: { color: "#244c38", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  groceryChoice: { borderColor: "#d8e4d9", borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  groceryChoiceText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  groceryCancel: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  groceryCancelText: { color: "#526354", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  disabledAction: { opacity: 0.5 },
  meta: { color: "#3e5b48", fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  description: { color: "#465a4d", fontFamily: sansFont, fontSize: 16, lineHeight: 24 },
  cooked: { borderTopColor: "#dce3d7", borderTopWidth: 1, gap: 12, marginTop: 10, paddingTop: 18 },
  heading: { color: "#244c38", fontFamily: serifFont, fontSize: 24, fontWeight: "700", marginTop: 10 },
  line: { color: "#263d2d", fontFamily: sansFont, fontSize: 16, lineHeight: 24 },
  ingredientRow: { gap: 2 },
  availability: { color: "#35644f", fontFamily: sansFont, fontSize: 13, fontWeight: "600", paddingLeft: 14 },
  partial: { color: "#8a6b2f" },
  missing: { color: "#9b4f40" },
  unknown: { color: "#69736b" },
});
