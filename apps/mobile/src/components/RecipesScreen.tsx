import { Link, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, patchJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import RecipeCover from "@/components/RecipeCover";
import { filterRecipes, formatMealType, isRecipeDetail, isRecipeList, type RecipeSummary } from "@/recipes/recipe";

export default function RecipesScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [mealType, setMealType] = useState<RecipeSummary["mealType"]>(null);
  const [showMealFilters, setShowMealFilters] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [favoritePendingId, setFavoritePendingId] = useState<string | null>(null);
  const favoritePendingRef = useRef<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    getJson("/api/recipes", isRecipeList, session.token).then(
      (result) => {
        if (!active) return;
        setRecipes(result.recipes);
        setError(null);
        setLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) {
          clearSession();
          return;
        }
        setError(caught instanceof Error ? caught.message : "Unable to load recipes.");
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, session.token]));

  async function refresh() {
    if (loading || favoritePendingRef.current !== null) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getJson("/api/recipes", isRecipeList, session.token);
      setRecipes(result.recipes);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
        return;
      }
      setError(caught instanceof Error ? caught.message : "Unable to load recipes.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleFavorite(recipe: RecipeSummary) {
    if (loading || favoritePendingRef.current !== null) return;
    favoritePendingRef.current = recipe.id;
    setFavoritePendingId(recipe.id);
    setFavoriteError(null);
    try {
      const updated = await patchJson(
        `/api/recipes/${encodeURIComponent(recipe.id)}`,
        { isFavorite: !recipe.isFavorite },
        isRecipeDetail,
        session.token,
      );
      setRecipes((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setFavoriteError("Recipe is no longer available.");
        setRecipes((current) => current.filter((item) => item.id !== recipe.id));
      } else {
        setFavoriteError(caught instanceof Error ? caught.message : "Unable to update favorite.");
      }
    } finally {
      favoritePendingRef.current = null;
      setFavoritePendingId(null);
    }
  }

  const visible = filterRecipes(recipes, query).filter((recipe) =>
    (!favoritesOnly || recipe.isFavorite) && (!mealType || recipe.mealType === mealType));

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.content}
        data={visible}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(recipe) => recipe.id}
        refreshing={loading && recipes.length > 0}
        onRefresh={() => { void refresh(); }}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Add recipe options" accessibilityState={{ expanded: showAddMenu }}
                onPress={() => setShowAddMenu((current) => !current)} style={styles.createButton}>
                <Text style={styles.createText}>+ Add</Text>
              </Pressable>
            </View>
            {showAddMenu ? <View style={styles.addMenu}>
              <Link href="/recipes/new" asChild>
                <Pressable accessibilityRole="button" style={styles.menuOption}><Text style={styles.menuText}>Create recipe</Text></Pressable>
              </Link>
              <Link href="/recipes/import" asChild>
                <Pressable accessibilityRole="button" style={styles.menuOption}><Text style={styles.menuText}>Import recipe</Text></Pressable>
              </Link>
            </View> : null}
            <TextInput
              accessibilityLabel="Search recipes"
              autoCorrect={false}
              onChangeText={setQuery}
              placeholder="Search name, description, ingredients"
              style={styles.search}
              value={query}
            />
            <View style={styles.filterRow}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: !favoritesOnly }} onPress={() => setFavoritesOnly(false)}
                style={[styles.filter, !favoritesOnly && styles.selectedFilter]}><Text style={!favoritesOnly ? styles.selectedFilterText : styles.filterText}>All</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: favoritesOnly }} onPress={() => setFavoritesOnly(true)}
                style={[styles.filter, favoritesOnly && styles.selectedFilter]}><Text style={favoritesOnly ? styles.selectedFilterText : styles.filterText}>Favorites</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showMealFilters }} onPress={() => setShowMealFilters((current) => !current)}
                style={styles.filter}><Text style={styles.filterText}>{mealType ? formatMealType(mealType) : "Meal type"} ▾</Text></Pressable>
            </View>
            {showMealFilters ? <View style={styles.filterRow}>
              {([null, "breakfast", "lunch", "dinner", "snack", "dessert"] as const).map((type) => (
                <Pressable key={type ?? "any"} accessibilityRole="button" accessibilityState={{ selected: mealType === type }}
                  onPress={() => { setMealType(type); setShowMealFilters(false); }}
                  style={[styles.filter, mealType === type && styles.selectedFilter]}>
                  <Text style={mealType === type ? styles.selectedFilterText : styles.filterText}>{formatMealType(type) ?? "Any meal"}</Text>
                </Pressable>
              ))}
            </View> : null}
            {loading ? <ActivityIndicator accessibilityLabel="Loading recipes" color="#35644f" /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
          </View>
        }
        ListEmptyComponent={!loading ? (
          <Text style={styles.empty}>{error ? "Pull down to try again." : query.trim() || favoritesOnly || mealType ? "No recipes match these filters." : "No recipes yet. Tap Add to create one."}</Text>
        ) : undefined}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Link href={{ pathname: "/recipes/[id]", params: { id: item.id } }} asChild>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}`} style={styles.cardMain}>
                <RecipeCover recipe={item} token={session.token} />
                <View style={styles.cardBody}>
                  <Text style={styles.name}>{item.name}</Text>
                  {item.description ? <Text numberOfLines={2} style={styles.description}>{item.description}</Text> : null}
                  <Text style={styles.meta}>{[
                    formatMealType(item.mealType),
                    item.timeMinutes ? `${item.timeMinutes} min` : null,
                    item.isFavorite ? "Favorite" : null,
                  ].filter(Boolean).join(" · ") || "View recipe"}</Text>
                </View>
              </Pressable>
            </Link>
            <Pressable accessibilityRole="button" accessibilityLabel={item.isFavorite ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
              accessibilityState={{ selected: item.isFavorite, disabled: loading || favoritePendingId !== null }} disabled={loading || favoritePendingId !== null}
              onPress={() => void toggleFavorite(item)} style={styles.favoriteButton}>
              <Text style={styles.favoriteText}>{favoritePendingId === item.id ? "…" : item.isFavorite ? "♥" : "♡"}</Text>
            </Pressable>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  header: { gap: 12, marginBottom: 18 },
  titleRow: { alignItems: "center", flexDirection: "row", justifyContent: "flex-end", gap: 12 },
  createButton: { backgroundColor: "#35644f", borderRadius: 10, minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  createText: { color: "#ffffff", fontSize: 16, fontWeight: "600" },
  addMenu: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 10, borderWidth: 1, padding: 4 },
  menuOption: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  menuText: { color: "#244c38", fontSize: 16, fontWeight: "600" },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filter: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  selectedFilter: { backgroundColor: "#35644f", borderColor: "#35644f" },
  filterText: { color: "#35644f", fontSize: 14, fontWeight: "600" },
  selectedFilterText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
  search: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 10, borderWidth: 1, color: "#1e3325", fontSize: 16, minHeight: 48, paddingHorizontal: 14 },
  error: { color: "#a12f2f", fontSize: 15, lineHeight: 21 },
  empty: { color: "#465a4d", fontSize: 17, paddingVertical: 20 },
  card: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", marginBottom: 10, padding: 12 },
  cardMain: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12 },
  favoriteButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44, marginLeft: 8 },
  favoriteText: { color: "#a8513a", fontSize: 27 },
  cardBody: { flex: 1, gap: 4 },
  name: { color: "#244c38", fontSize: 17, fontWeight: "600" },
  description: { color: "#465a4d", fontSize: 14 },
  meta: { color: "#526354", fontSize: 13 },
});
