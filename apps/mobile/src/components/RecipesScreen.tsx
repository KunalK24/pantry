import { isRecipeDetail, isRecipeSummaryPage, type RecipeMealType, type RecipeSummary } from "@pantry/shared/recipe";
import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, patchJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import RecipeCover from "@/components/RecipeCover";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatMealType, recipeListPath, recipesOf } from "@/recipes/recipe";
import { sansFont, serifFont } from "@/theme/typography";

const mealFilters = [null, "breakfast", "lunch", "dinner", "snack", "dessert"] as const;
const PAGE_SIZE = 24;

export default function RecipesScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [readyOnly, setReadyOnly] = useState(false);
  const [mealType, setMealType] = useState<RecipeMealType | null>(null);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [favoritePendingId, setFavoritePendingId] = useState<string | null>(null);
  const favoritePendingRef = useRef<string | null>(null);

  const path = recipeListPath({ query: useDebouncedValue(query), mealType, favorite: favoritesOnly, ready: readyOnly });
  const list = usePagedList({ path, pageSize: PAGE_SIZE, isPage: isRecipeSummaryPage, itemsOf: recipesOf, token: session.token, onUnauthorized: clearSession });
  const { items: recipes, loading, error } = list;

  function setFavorite(id: string, isFavorite: boolean) {
    list.updatePages((page) => ({ ...page, recipes: page.recipes.map((recipe) => recipe.id === id ? { ...recipe, isFavorite } : recipe) }));
  }

  async function toggleFavorite(recipe: RecipeSummary) {
    if (loading || favoritePendingRef.current !== null) return;
    favoritePendingRef.current = recipe.id;
    setFavoritePendingId(recipe.id);
    setFavoriteError(null);
    const nextFavorite = !recipe.isFavorite;
    setFavorite(recipe.id, nextFavorite);
    try {
      await patchJson(
        `/api/recipes/${encodeURIComponent(recipe.id)}`,
        { isFavorite: nextFavorite },
        isRecipeDetail,
        session.token,
      );
    } catch (caught) {
      setFavorite(recipe.id, recipe.isFavorite);
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setFavoriteError("Recipe is no longer available.");
      } else {
        setFavoriteError(caught instanceof Error ? caught.message : "Unable to update favorite.");
      }
    } finally {
      favoritePendingRef.current = null;
      setFavoritePendingId(null);
    }
  }

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.screen}>
      <FlatList
        contentContainerStyle={styles.content}
        data={recipes}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(recipe) => recipe.id}
        refreshing={loading && recipes.length > 0 && !list.isStale}
        onRefresh={() => { if (!favoritePendingId) void list.refresh(); }}
        onEndReached={() => { void list.loadMore(); }}
        onEndReachedThreshold={1}
        ListFooterComponent={list.loadingMore ? <ActivityIndicator accessibilityLabel="Loading more recipes" color="#35644f" /> : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.toolbar}>
              <Link href="/recipes/new" asChild>
                <Pressable accessibilityRole="button" accessibilityLabel="Create recipe" style={styles.createButton}>
                  <Text style={styles.createButtonText}>Add recipe</Text>
                </Pressable>
              </Link>
              <Link href="/recipes/import" asChild>
                <Pressable accessibilityRole="button" accessibilityLabel="Import recipe" style={styles.secondaryAction}>
                  <Text style={styles.secondaryActionText}>Import recipe</Text>
                </Pressable>
              </Link>
            </View>
            <View style={styles.expandedSearch}>
                <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor="#526354" size={20} />
                <TextInput
                  accessibilityLabel="Search recipes"
                  autoCorrect={false}
                  onChangeText={setQuery}
                  placeholder="Search recipes"
                  style={styles.search}
                  value={query}
                />
                {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} style={styles.clearSearch}>
                  <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} tintColor="#526354" size={17} />
                </Pressable> : null}
            </View>
            <View style={styles.filterHeading}>
              <Text style={styles.filterLabel}>MEAL TYPE</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Favorites only" accessibilityState={{ selected: favoritesOnly }} onPress={() => setFavoritesOnly((current) => !current)}
                style={[styles.favoriteToggle, favoritesOnly && styles.favoriteToggleSelected]}>
                <SymbolView name={{ ios: favoritesOnly ? "heart.fill" : "heart", android: "favorite", web: "favorite" }} tintColor={favoritesOnly ? "#ffffff" : "#a8513a"} size={18} />
                <Text style={favoritesOnly ? styles.favoriteToggleTextSelected : styles.favoriteToggleText}>Favorites</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {mealFilters.map((type) => (
                <Pressable key={type ?? "any"} accessibilityRole="button" accessibilityState={{ selected: mealType === type }} onPress={() => setMealType(type)}
                  style={[styles.filter, mealType === type && styles.selectedFilter]}>
                  <Text style={mealType === type ? styles.selectedFilterText : styles.filterText}>{type ? formatMealType(type) : "All meals"}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" accessibilityLabel="Ready to cook with pantry ingredients" accessibilityState={{ selected: readyOnly }} onPress={() => setReadyOnly((current) => !current)}
              style={[styles.readyFilter, readyOnly && styles.selectedFilter]}>
              <Text style={readyOnly ? styles.selectedFilterText : styles.filterText}>Ready to cook</Text>
            </Pressable>
            {loading ? <ActivityIndicator accessibilityLabel="Loading recipes" color="#35644f" /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
          </View>
        }
        ListEmptyComponent={!loading ? (
          <Text style={styles.empty}>{error ? "Pull down to try again." : query.trim() || favoritesOnly || mealType || readyOnly ? "No recipes match these filters." : "No recipes yet. Import one from a link, photo, or text above, or add your own."}</Text>
        ) : undefined}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Link href={{ pathname: "/recipes/[id]", params: { id: item.id } }} asChild>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}`} style={styles.cardMain}>
                <RecipeCover recipe={item} token={session.token} />
                <View style={styles.cardBody}>
                  <Text style={styles.name}>{item.name}</Text>
                  {item.mealType || item.timeMinutes ? <Text style={styles.meta}>{[
                    formatMealType(item.mealType),
                    item.timeMinutes ? `${item.timeMinutes} min` : null,
                  ].filter(Boolean).join(" · ")}</Text> : null}
                  {item.description ? <Text numberOfLines={2} style={styles.description}>{item.description}</Text> : null}
                  <Text style={styles.meta}>{item.ingredientCount} {item.ingredientCount === 1 ? "ingredient" : "ingredients"}</Text>
                  <Text style={styles.availability}>
                    {item.availability.isReady ? "Ready to cook · " : ""}{item.availability.available}/{item.availability.total} ingredients available
                  </Text>
                </View>
              </Pressable>
            </Link>
            <Pressable accessibilityRole="button" accessibilityLabel={item.isFavorite ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
              accessibilityState={{ selected: item.isFavorite, disabled: loading || favoritePendingId !== null }} disabled={loading || favoritePendingId !== null}
              onPress={() => void toggleFavorite(item)} style={styles.favoriteButton}>
              <SymbolView name={{ ios: item.isFavorite ? "heart.fill" : "heart", android: item.isFavorite ? "favorite" : "favorite_border", web: item.isFavorite ? "favorite" : "favorite_border" }}
                tintColor="#a8513a" size={24} />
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
  header: { gap: 14, marginBottom: 18 },
  toolbar: { alignItems: "center", flexDirection: "row", justifyContent: "flex-start", gap: 10 },
  iconButton: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, justifyContent: "center", minHeight: 46, minWidth: 46 },
  secondaryAction: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, justifyContent: "center", minHeight: 46, paddingHorizontal: 12 },
  secondaryActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  expandedSearch: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 46, paddingLeft: 12, paddingRight: 4 },
  clearSearch: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 32 },
  createButton: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 12, justifyContent: "center", minHeight: 46, paddingHorizontal: 12 },
  createButtonText: { color: "#ffffff", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  filterRow: { gap: 8, paddingRight: 20 },
  readyFilter: { alignSelf: "flex-start", borderColor: "#d8e4d9", borderRadius: 20, borderWidth: 1, justifyContent: "center", minHeight: 40, paddingHorizontal: 13 },
  filterHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: -6 },
  filterLabel: { color: "#526354", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  favoriteToggle: { alignItems: "center", borderColor: "#d8e4d9", borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 36, paddingHorizontal: 10 },
  favoriteToggleSelected: { backgroundColor: "#35644f", borderColor: "#35644f" },
  favoriteToggleText: { color: "#35644f", fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  favoriteToggleTextSelected: { color: "#ffffff", fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  filter: { alignItems: "center", borderColor: "#d8e4d9", borderRadius: 20, borderWidth: 1, flexDirection: "row", justifyContent: "center", minHeight: 40, paddingHorizontal: 13 },
  selectedFilter: { backgroundColor: "#35644f", borderColor: "#35644f" },
  filterText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  selectedFilterText: { color: "#ffffff", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  search: { color: "#1e3325", flex: 1, fontFamily: sansFont, fontSize: 16, minHeight: 44, minWidth: 0, paddingVertical: 0 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  empty: { color: "#465a4d", fontFamily: sansFont, fontSize: 17, paddingVertical: 20 },
  card: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", marginBottom: 10, padding: 12 },
  cardMain: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12 },
  favoriteButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44, marginLeft: 8 },
  cardBody: { flex: 1, gap: 4 },
  name: { color: "#244c38", fontFamily: serifFont, fontSize: 19, fontWeight: "700" },
  meta: { color: "#526354", fontFamily: sansFont, fontSize: 15 },
  description: { color: "#526354", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  availability: { color: "#35644f", fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
});
