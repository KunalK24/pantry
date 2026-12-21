import { isRecipeSummaryPage, type RecipeMealType, type RecipeSummary } from "@pantry/shared/recipe";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import RecipeCover from "@/components/RecipeCover";
import { Banner, SheetHeader } from "@/components/ui/form";
import { FilterChip } from "@/components/ui/filters";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatMealType, recipeListPath, recipesOf } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const mealTypes: RecipeMealType[] = ["breakfast", "lunch", "dinner", "snack", "dessert"];

/** A page sheet for choosing the recipe to plan. Tapping a recipe adds it and closes the sheet. */
export default function PlannerRecipePicker({ visible, title, context, token, onUnauthorized, onPick, onClose }: {
  visible: boolean;
  title: string;
  /** The day, shown under the title. */
  context: string;
  token: string;
  onUnauthorized: () => void;
  onPick: (recipe: RecipeSummary) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [mealType, setMealType] = useState<RecipeMealType | null>(null);
  const picks = usePagedList({
    path: recipeListPath({ query: useDebouncedValue(query), mealType }), pageSize: 30, isPage: isRecipeSummaryPage,
    itemsOf: recipesOf, token, onUnauthorized, enabled: visible,
  });

  function close() {
    setQuery("");
    setMealType(null);
    onClose();
  }

  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <View style={styles.screen}>
      <SheetHeader title={title} left={{ label: "Cancel", accessibilityLabel: "Cancel adding a recipe", onPress: close }} />
      <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <Text style={styles.context}>{context}</Text>
        <View style={styles.search}>
          <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor={colors.textMuted} size={16} weight="medium" />
          <TextInput accessibilityLabel="Search recipes to plan" autoCorrect={false} clearButtonMode="while-editing" onChangeText={setQuery}
            placeholder="Search Recipes" placeholderTextColor={colors.textMuted} returnKeyType="search" style={styles.searchInput} value={query} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroller}>
          <FilterChip label="All" selected={mealType === null} onPress={() => setMealType(null)} />
          {mealTypes.map((type) => <FilterChip key={type} label={formatMealType(type) ?? type} selected={mealType === type}
            onPress={() => setMealType(mealType === type ? null : type)} />)}
        </ScrollView>
        {picks.error ? <Banner>{picks.error}</Banner> : null}
        {picks.loading && picks.items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
        {!picks.loading && !picks.error && picks.items.length === 0 ? <Text style={styles.muted}>No recipes match.</Text> : null}
        {picks.items.length ? <View style={styles.card}>
          {picks.items.map((recipe, index) => {
            const { isReady, available, total } = recipe.availability;
            return <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Plan ${recipe.name}`} onPress={() => { onPick(recipe); close(); }}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
              <RecipeCover recipe={recipe} style={styles.cover} token={token} />
              <View style={styles.copy}>
                <Text numberOfLines={2} style={styles.name}>{recipe.name}</Text>
                <Text style={isReady ? styles.ready : styles.muted}>
                  {isReady ? "Everything on hand" : total > 0 ? `${available} of ${total} on hand` : recipe.timeMinutes ? `${recipe.timeMinutes} min` : " "}
                </Text>
              </View>
              <View style={styles.add}>
                <SymbolView name={{ ios: "plus", android: "add", web: "add" }} tintColor={colors.primary} size={14} weight="bold" />
              </View>
            </Pressable>;
          })}
        </View> : null}
        {picks.latest?.nextCursor ? <Pressable accessibilityRole="button" disabled={picks.loadingMore} onPress={() => void picks.loadMore()} style={styles.more}>
          <Text style={styles.moreText}>{picks.loadingMore ? "Loading…" : "Show more recipes"}</Text>
        </Pressable> : null}
      </ScrollView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1, paddingTop: 8 },
  content: { gap: 12, padding: 16, paddingBottom: 40 },
  context: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, fontWeight: "600", marginTop: -4, textAlign: "center" },
  search: {
    alignItems: "center", backgroundColor: colors.surface, borderRadius: 12, flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 12,
  },
  searchInput: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, paddingVertical: 10 },
  chipScroller: { marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16 },
  card: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden" },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 68, paddingHorizontal: 10, paddingVertical: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { backgroundColor: colors.surfaceMuted },
  cover: { borderRadius: 12, height: 56, width: 56 },
  copy: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 16, fontWeight: "700" },
  muted: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  ready: { color: colors.primary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  add: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 15, height: 30, justifyContent: "center", width: 30 },
  more: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  moreText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
});
