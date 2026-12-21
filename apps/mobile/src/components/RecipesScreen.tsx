import { isRecipeDetail, isRecipeSummaryPage, type RecipeMealType, type RecipeSummary } from "@pantry/shared/recipe";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, patchJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import SearchField from "@/components/SearchField";
import { ActiveFilters, FilterButton, FilterChip as Chip, FilterGroup, FilterSheet, filterStyles } from "@/components/ui/filters";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatMealType, recipeListPath, recipesOf } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const mealTypes: RecipeMealType[] = ["breakfast", "lunch", "dinner", "snack", "dessert"];
const PAGE_SIZE = 24;

type Filters = { mealType: RecipeMealType | null; favoritesOnly: boolean; readyOnly: boolean };
const noFilters: Filters = { mealType: null, favoritesOnly: false, readyOnly: false };

export default function RecipesScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const bottomSpace = useTabBarSpace();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(noFilters);
  const [draftFilters, setDraftFilters] = useState<Filters | null>(null);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [favoritePendingId, setFavoritePendingId] = useState<string | null>(null);
  const favoritePendingRef = useRef<string | null>(null);
  const { mealType, favoritesOnly, readyOnly } = filters;
  const activeCount = Number(mealType !== null) + Number(favoritesOnly) + Number(readyOnly);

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
      await patchJson(`/api/recipes/${encodeURIComponent(recipe.id)}`, { isFavorite: nextFavorite }, isRecipeDetail, session.token);
    } catch (caught) {
      setFavorite(recipe.id, recipe.isFavorite);
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else if (caught instanceof ApiError && caught.status === 404) setFavoriteError("Recipe is no longer available.");
      else setFavoriteError(caught instanceof Error ? caught.message : "Unable to update favorite.");
    } finally {
      favoritePendingRef.current = null;
      setFavoritePendingId(null);
    }
  }

  const draft = draftFilters ?? filters;

  return (
    <View style={styles.screen}>
      <FlatList
        contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
        data={recipes}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(recipe) => recipe.id}
        refreshing={loading && recipes.length > 0 && !list.isStale}
        onRefresh={() => { if (!favoritePendingId) void list.refresh(); }}
        onEndReached={() => { void list.loadMore(); }}
        onEndReachedThreshold={1}
        ListFooterComponent={list.loadingMore ? <ActivityIndicator accessibilityLabel="Loading more recipes" color={colors.primary} /> : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={filterStyles.searchRow}>
              <SearchField label="Search recipes" placeholder="Search Recipes" value={query} onChange={setQuery} />
              <FilterButton activeCount={activeCount} onPress={() => setDraftFilters(filters)} />
            </View>
            {activeCount ? <ActiveFilters>
              {mealType ? <Chip label={formatMealType(mealType) ?? ""} selected icon="close" onPress={() => setFilters({ ...filters, mealType: null })} /> : null}
              {favoritesOnly ? <Chip label="Favorites" selected icon="close" onPress={() => setFilters({ ...filters, favoritesOnly: false })} /> : null}
              {readyOnly ? <Chip label="Ready to cook" selected icon="close" onPress={() => setFilters({ ...filters, readyOnly: false })} /> : null}
            </ActiveFilters> : null}
            {loading && recipes.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
          </View>
        }
        ListEmptyComponent={!loading ? <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{error ? "Recipes didn’t load" : query.trim() || activeCount ? "No matches" : "No recipes yet"}</Text>
          <Text style={styles.emptyBody}>{error ? "Pull down to try again." : query.trim() || activeCount ? "Try a different search or clear a filter." : "Tap + to import one from a link, photo or text, or write your own."}</Text>
        </View> : undefined}
        renderItem={({ item }) => {
          const meta = [formatMealType(item.mealType), item.timeMinutes ? `${item.timeMinutes} min` : null].filter(Boolean).join(" · ");
          const { available, total, isReady } = item.availability;
          return <View style={styles.card}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.name}`}
                onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: item.id } })} style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}>
                <RecipeCover recipe={item} token={session.token} style={styles.cover} />
                <View style={styles.cardBody}>
                  <Text numberOfLines={2} style={styles.name}>{item.name}</Text>
                  {meta ? <Text numberOfLines={1} style={styles.meta}>{meta}</Text> : null}
                  {isReady ? <Text style={styles.ready}>Ready to cook</Text> :
                    total > 0 ? <Text style={styles.meta}>{available} of {total} on hand</Text> : null}
                </View>
              </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={item.isFavorite ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
              accessibilityState={{ selected: item.isFavorite, disabled: loading || favoritePendingId !== null }} disabled={loading || favoritePendingId !== null}
              hitSlop={4} onPress={() => void toggleFavorite(item)} style={styles.favoriteButton}>
              <SymbolView name={{ ios: item.isFavorite ? "heart.fill" : "heart", android: item.isFavorite ? "favorite" : "favorite_border", web: item.isFavorite ? "favorite" : "favorite_border" }}
                tintColor={colors.accent} size={20} />
            </Pressable>
          </View>;
        }}
      />

      <FilterSheet visible={draftFilters !== null} applyLabel="Show recipes" onClose={() => setDraftFilters(null)}
        onReset={() => setDraftFilters(noFilters)} onApply={() => { setFilters(draft); setDraftFilters(null); }}>
        <FilterGroup label="Meal">
          {mealTypes.map((type) => <Chip key={type} label={formatMealType(type) ?? type} selected={draft.mealType === type}
            onPress={() => setDraftFilters({ ...draft, mealType: draft.mealType === type ? null : type })} />)}
        </FilterGroup>
        <FilterGroup label="Show">
          <Chip label="Favorites" icon="heart" selected={draft.favoritesOnly} onPress={() => setDraftFilters({ ...draft, favoritesOnly: !draft.favoritesOnly })} />
          <Chip label="Ready to cook" selected={draft.readyOnly} onPress={() => setDraftFilters({ ...draft, readyOnly: !draft.readyOnly })} />
        </FilterGroup>
      </FilterSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 4 },
  header: { gap: 10, marginBottom: 12 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  empty: { alignItems: "center", gap: 6, paddingHorizontal: 20, paddingVertical: 48 },
  emptyTitle: { color: colors.text, fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  emptyBody: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21, textAlign: "center" },
  card: {
    alignItems: "center", backgroundColor: colors.surface, borderRadius: 16, flexDirection: "row", marginBottom: 10, paddingRight: 4,
    shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
  },
  cardMain: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12, padding: 10 },
  pressed: { opacity: 0.7 },
  cover: { borderRadius: 12, height: 72, width: 72 },
  cardBody: { flex: 1, gap: 3, minWidth: 0 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 17, fontWeight: "700", lineHeight: 21 },
  meta: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  ready: { color: colors.primary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  favoriteButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
});
