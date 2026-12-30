import { isRecipeDetail, isRecipeSummaryPage, type RecipeMealType, type RecipeSummary } from "@pantry/shared/recipe";
import { assumedStaplesText } from "@pantry/shared/staples";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ApiError, patchJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import { EmptyShelf } from "@/components/Shelf";
import SearchField from "@/components/SearchField";
import { ActiveFilters, FilterButton, FilterChip as Chip, FilterGroup, FilterSheet, filterStyles } from "@/components/ui/filters";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatMealType, recipeListPath, recipesOf } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const mealTypes: RecipeMealType[] = ["breakfast", "lunch", "dinner", "snack", "dessert"];
const PAGE_SIZE = 24;
const EDGE = 20;
const GAP = 12;

type Filters = { mealType: RecipeMealType | null; favoritesOnly: boolean; sharedOnly: boolean; readyOnly: boolean };
const noFilters: Filters = { mealType: null, favoritesOnly: false, sharedOnly: false, readyOnly: false };

/** `startShared` opens the list on what friends can see. */
export default function RecipesScreen({ session, startShared = false }: { session: Session; startShared?: boolean }) {
  const { clearSession } = useAuth();
  const bottomSpace = useTabBarSpace();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - EDGE * 2 - GAP) / 2);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>({ ...noFilters, sharedOnly: startShared });
  const [draftFilters, setDraftFilters] = useState<Filters | null>(null);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [favoritePendingId, setFavoritePendingId] = useState<string | null>(null);
  const favoritePendingRef = useRef<string | null>(null);
  const { mealType, favoritesOnly, sharedOnly, readyOnly } = filters;
  const activeCount = Number(mealType !== null) + Number(favoritesOnly) + Number(sharedOnly) + Number(readyOnly);
  const hasSharedNone = sharedOnly && activeCount === 1 && !query.trim();

  const path = recipeListPath({ query: useDebouncedValue(query), mealType, favorite: favoritesOnly, shared: sharedOnly, ready: readyOnly });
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
        columnWrapperStyle={styles.columns}
        data={recipes}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(recipe) => recipe.id}
        numColumns={2}
        refreshing={list.refreshing}
        onRefresh={() => { if (!favoritePendingId) void list.pullToRefresh(); }}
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
              {favoritesOnly ? <Chip tone="recipes" label="Favorites" selected icon="close" onPress={() => setFilters({ ...filters, favoritesOnly: false })} /> : null}
              {sharedOnly ? <Chip label="Shared with friends" selected icon="close" onPress={() => setFilters({ ...filters, sharedOnly: false })} /> : null}
              {readyOnly ? <Chip label="Ready to cook" selected icon="close" onPress={() => setFilters({ ...filters, readyOnly: false })} /> : null}
            </ActiveFilters> : null}
            {loading && recipes.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
          </View>
        }
        ListEmptyComponent={!loading ? <EmptyShelf foods={["bowl", "books", "basil"]}
          title={error ? "Recipes didn’t load" : hasSharedNone ? "Nothing shared yet" : query.trim() || activeCount ? "No matches" : "No recipes yet"}
          body={error ? "Pull down to try again." : hasSharedNone ? "Open a recipe and turn on “Share with friends”." : query.trim() || activeCount ? "Try a different search or clear a filter." : "Tap + to import one from a link, photo or text, or write your own."} /> : undefined}
        renderItem={({ item }) => {
          const meta = [formatMealType(item.mealType), item.timeMinutes ? `${item.timeMinutes} min` : null].filter(Boolean).join(" · ");
          const { available, total, isReady, assumed } = item.availability;
          return <View style={[styles.card, { width: cardWidth }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={[`Open ${item.name}`, meta, isReady ? "Ready to cook" : null, assumedStaplesText(assumed)].filter(Boolean).join(", ")}
              onPress={() => router.push({ pathname: "/recipes/[id]", params: { id: item.id } })} style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}>
              <RecipeCover recipe={item} token={session.token} style={{ borderRadius: 0, height: Math.round(cardWidth * 0.8), width: cardWidth }} />
              <View style={styles.cardBody}>
                {meta ? <Text numberOfLines={1} style={styles.meta}>{meta}</Text> : null}
                <Text numberOfLines={2} style={styles.name}>{item.name}</Text>
                <View style={styles.cardFoot}>
                  {isReady ? <Text style={styles.ready}>Ready to cook</Text> :
                    total > 0 ? <Text style={styles.onHand}>{available} of {total} on hand</Text> : null}
                  {assumed ? <Text style={styles.assumed}>{assumedStaplesText(assumed)}</Text> : null}
                </View>
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={item.isFavorite ? `Remove ${item.name} from favorites` : `Add ${item.name} to favorites`}
              accessibilityState={{ selected: item.isFavorite, disabled: loading || favoritePendingId !== null }} disabled={loading || favoritePendingId !== null}
              hitSlop={4} onPress={() => void toggleFavorite(item)} style={styles.favoriteButton}>
              <SymbolView name={{ ios: item.isFavorite ? "heart.fill" : "heart", android: item.isFavorite ? "favorite" : "favorite_border", web: item.isFavorite ? "favorite" : "favorite_border" }}
                tintColor={colors.accent} size={18} />
            </Pressable>
          </View>;
        }}
      />

      <FilterSheet tone="recipes" visible={draftFilters !== null} applyLabel="Show recipes" onClose={() => setDraftFilters(null)}
        onReset={() => setDraftFilters(noFilters)} onApply={() => { setFilters(draft); setDraftFilters(null); }}>
        <FilterGroup label="Meal">
          {mealTypes.map((type) => <Chip tone="recipes" key={type} label={formatMealType(type) ?? type} selected={draft.mealType === type}
            onPress={() => setDraftFilters({ ...draft, mealType: draft.mealType === type ? null : type })} />)}
        </FilterGroup>
        <FilterGroup label="Show">
          <Chip tone="recipes" label="Favorites" icon="heart" selected={draft.favoritesOnly} onPress={() => setDraftFilters({ ...draft, favoritesOnly: !draft.favoritesOnly })} />
          <Chip tone="recipes" label="Shared with friends" selected={draft.sharedOnly} onPress={() => setDraftFilters({ ...draft, sharedOnly: !draft.sharedOnly })} />
          <Chip tone="recipes" label="Ready to cook" selected={draft.readyOnly} onPress={() => setDraftFilters({ ...draft, readyOnly: !draft.readyOnly })} />
        </FilterGroup>
      </FilterSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: EDGE, paddingTop: 16 },
  header: { gap: 10, marginBottom: 14 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  columns: { gap: GAP, marginBottom: GAP },
  card: { backgroundColor: colors.recipeCard, borderColor: colors.border, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  cardMain: { flex: 1 },
  pressed: { opacity: 0.7 },
  cardBody: { flex: 1, gap: 4, padding: 12 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "700", letterSpacing: -0.3, lineHeight: 22 },
  meta: { color: colors.accent, fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  onHand: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, paddingVertical: 3 },
  // Pushed to the bottom so badges line up across a row.
  cardFoot: { flex: 1, justifyContent: "flex-end", marginTop: 4 },
  ready: { alignSelf: "flex-start", backgroundColor: colors.mustard, borderRadius: 11, color: colors.text, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 9, paddingVertical: 4 },
  assumed: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, lineHeight: 17 },
  favoriteButton: {
    alignItems: "center", backgroundColor: colors.onPrimary, borderRadius: 18, height: 36, justifyContent: "center", position: "absolute", right: 8, top: 8, width: 36,
  },
});
