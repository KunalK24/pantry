import { isRecipeSummaryPage, type RecipeSummaryPage } from "@pantry/shared/recipe";
import {
  avoidGroupLabels, avoidNote, bankRecipeListPath, countBankFilters, dietLabels, pantryFitLabels, removeAvoidedFood, toggleAvoidGroup, type BankFilters,
} from "@pantry/shared/recipe-bank";
import { assumedStaplesText } from "@pantry/shared/staples";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useAuth, type Session } from "@/auth/session";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import SearchField from "@/components/SearchField";
import { EmptyShelf } from "@/components/Shelf";
import { ActiveFilters, FilterButton, FilterChip, filterStyles } from "@/components/ui/filters";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

import BankFilterSheet from "./BankFilterSheet";

const EDGE = 20;
const GAP = 12;
const recipesOf = (page: RecipeSummaryPage) => page.recipes;

/** Pantry's own recipes with a search and filters. The ones this person has the most for come first. */
export default function BankRecipeList({ session, filters, onChangeFilters }: {
  session: Session; filters: BankFilters; onChangeFilters: (filters: BankFilters) => void;
}) {
  const { clearSession } = useAuth();
  const bottomSpace = useTabBarSpace();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - EDGE * 2 - GAP) / 2);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = useDebouncedValue(search).trim();
  const path = bankRecipeListPath(query, filters);
  const activeCount = countBankFilters(filters);
  const list = usePagedList({ path, pageSize: 24, isPage: isRecipeSummaryPage, itemsOf: recipesOf, token: session.token, onUnauthorized: clearSession });
  const { items, loading, error } = list;
  const isSearching = Boolean(search.trim() || query);

  return <><FlatList
    columnWrapperStyle={styles.columns}
    contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
    data={items}
    keyboardDismissMode="on-drag"
    keyboardShouldPersistTaps="handled"
    keyExtractor={(recipe) => recipe.id}
    numColumns={2}
    onEndReached={() => { void list.loadMore(); }}
    onEndReachedThreshold={1}
    onRefresh={() => { void list.pullToRefresh(); }}
    refreshing={list.refreshing}
    ListFooterComponent={list.loadingMore ? <ActivityIndicator accessibilityLabel="Loading more recipes" color={colors.primary} /> : undefined}
    ListHeaderComponent={<View style={styles.header}>
      <Text style={styles.intro}>Recipes for when you need an idea. The ones you have the most ingredients for come first.</Text>
      {items.length > 0 || isSearching || activeCount ? <View style={filterStyles.searchRow}>
        <SearchField label="Search recipe ideas" placeholder="Search recipe ideas" value={search} onChange={setSearch} />
        <FilterButton activeCount={activeCount} onPress={() => setFiltersOpen(true)} />
      </View> : null}
      {activeCount ? <ActiveFilters>
        {filters.fit ? <FilterChip tone="recipes" label={pantryFitLabels[filters.fit]} selected icon="close" onPress={() => onChangeFilters({ ...filters, fit: null })} /> : null}
        {filters.diet ? <FilterChip tone="recipes" label={dietLabels[filters.diet]} selected icon="close" onPress={() => onChangeFilters({ ...filters, diet: null })} /> : null}
        {filters.groups.map((group) => <FilterChip tone="recipes" key={group} label={`No ${avoidGroupLabels[group].toLowerCase()}`} selected icon="close"
          onPress={() => onChangeFilters(toggleAvoidGroup(filters, group))} />)}
        {filters.foods.map((food) => <FilterChip tone="recipes" key={`food:${food}`} label={`No ${food}`} selected icon="close"
          onPress={() => onChangeFilters(removeAvoidedFood(filters, food))} />)}
      </ActiveFilters> : null}
      {filters.diet || filters.groups.length + filters.foods.length > 0 ? <Text style={styles.note}>{avoidNote}</Text> : null}
      {loading && items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>}
    ListEmptyComponent={!loading ? <EmptyShelf foods={["books", "jar"]}
      title={error ? "Recipes didn’t load" : isSearching || activeCount ? "No matches" : "No recipe ideas yet"}
      body={error ? "Pull down to try again." : activeCount ? "Try turning off a filter." : isSearching ? "Try a recipe name or an ingredient." : "Check back soon."} /> : undefined}
    renderItem={({ item }) => {
      const { available, total, isReady, assumed } = item.availability;
      const time = item.timeMinutes ? `${item.timeMinutes} min` : null;
      return <Pressable accessibilityRole="button" accessibilityLabel={[`Open ${item.name}`, time, isReady ? "Ready to cook" : null, assumedStaplesText(assumed)].filter(Boolean).join(", ")}
        onPress={() => router.push({ pathname: "/recipe-ideas/[id]", params: { id: item.id } })}
        style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && styles.pressed]}>
        <RecipeCover recipe={item} token={session.token} style={{ borderRadius: 0, height: Math.round(cardWidth * 0.8), width: cardWidth }} />
        <View style={styles.cardBody}>
          {time ? <Text numberOfLines={1} style={styles.meta}>{time}</Text> : null}
          <Text numberOfLines={2} style={styles.name}>{item.name}</Text>
          <View style={styles.cardFoot}>
            {isReady ? <Text style={styles.ready}>Ready to cook</Text> : total > 0 ? <Text style={styles.onHand}>{available} of {total} on hand</Text> : null}
            {assumed ? <Text style={styles.assumed}>{assumedStaplesText(assumed)}</Text> : null}
          </View>
        </View>
      </Pressable>;
    }}
  />
  {filtersOpen ? <BankFilterSheet filters={filters} onClose={() => setFiltersOpen(false)}
    onApply={(next) => { onChangeFilters(next); setFiltersOpen(false); }} /> : null}</>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: EDGE, paddingTop: 18 },
  header: { gap: 16, marginBottom: 16 },
  intro: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  columns: { gap: GAP, marginBottom: GAP },
  card: { backgroundColor: colors.recipeCard, borderColor: colors.border, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  pressed: { opacity: 0.7 },
  cardBody: { flex: 1, gap: 4, padding: 12 },
  meta: { color: colors.accent, fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "700", letterSpacing: -0.3, lineHeight: 22 },
  cardFoot: { flex: 1, justifyContent: "flex-end", marginTop: 4 },
  onHand: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, paddingVertical: 3 },
  ready: { alignSelf: "flex-start", backgroundColor: colors.mustard, borderRadius: 11, color: colors.text, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 9, paddingVertical: 4 },
  assumed: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, lineHeight: 17 },
});
