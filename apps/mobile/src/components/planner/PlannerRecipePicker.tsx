import { isRecipeSummaryPage, type RecipeMealType, type RecipeSummary } from "@pantry/shared/recipe";
import { MAX_SIMPLE_MEAL_NAME, type SimpleMealText } from "@pantry/shared/simple-meal";
import { assumedStaplesText } from "@pantry/shared/staples";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import SimpleMealForm from "@/components/planner/SimpleMealForm";
import RecipeCover from "@/components/RecipeCover";
import SearchField from "@/components/SearchField";
import { FoodIcon } from "@/components/Shelf";
import { Banner } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { FilterChip } from "@/components/ui/filters";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatMealType, recipeListPath, recipesOf } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const mealTypes: RecipeMealType[] = ["breakfast", "lunch", "dinner", "snack", "dessert"];

/** A page sheet for choosing the recipe to plan, or writing in a meal without one. Tapping a recipe adds it and closes the sheet. */
export default function PlannerRecipePicker({ visible, title, context, token, onUnauthorized, onPick, onAddSimple, onClose }: {
  visible: boolean;
  title: string;
  /** The day, shown under the title. */
  context: string;
  token: string;
  onUnauthorized: () => void;
  onPick: (recipe: RecipeSummary) => void;
  onAddSimple: (meal: SimpleMealText) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [mealType, setMealType] = useState<RecipeMealType | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const picks = usePagedList({
    path: recipeListPath({ query: useDebouncedValue(query), mealType }), pageSize: 30, isPage: isRecipeSummaryPage,
    itemsOf: recipesOf, token, onUnauthorized, enabled: visible,
  });

  function close() {
    setQuery("");
    setMealType(null);
    setIsWriting(false);
    onClose();
  }

  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    {isWriting ? <SimpleMealForm context={context} initial={{ name: query.trim().slice(0, MAX_SIMPLE_MEAL_NAME), ingredients: [] }}
      leaveLabel="Back" onLeave={() => setIsWriting(false)} onSave={(meal) => { onAddSimple(meal); close(); }} saveLabel="Add" />
    : <View style={styles.screen}>
      <SheetHeader tone="planner" title={title} subtitle={context} left={{ label: "Cancel", accessibilityLabel: "Cancel adding a meal", onPress: close }} />
      <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <View style={styles.search}><SearchField label="Search recipes to plan" placeholder="Search Recipes" value={query} onChange={setQuery} /></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroller}>
          <FilterChip tone="planner" label="All" selected={mealType === null} onPress={() => setMealType(null)} />
          {mealTypes.map((type) => <FilterChip key={type} tone="planner" label={formatMealType(type) ?? type} selected={mealType === type}
            onPress={() => setMealType(mealType === type ? null : type)} />)}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={() => setIsWriting(true)} style={({ pressed }) => [styles.simple, pressed && styles.simplePressed]}>
          <View style={styles.simpleTile}><FoodIcon food="bag" size={38} /></View>
          <Text style={[styles.name, styles.copy]}>A meal without a recipe</Text>
          <View style={styles.add}>
            <SymbolView name={{ ios: "plus", android: "add", web: "add" }} tintColor={colors.plum} size={14} weight="bold" />
          </View>
        </Pressable>
        {picks.error ? <Banner>{picks.error}</Banner> : null}
        {picks.loading && picks.items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
        {!picks.loading && !picks.error && picks.items.length === 0 ? <Text style={styles.muted}>No recipes match.</Text> : null}
        {picks.items.length ? <View style={styles.card}>
          {picks.items.map((recipe, index) => {
            const { isReady, available, total, assumed } = recipe.availability;
            return <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Plan ${recipe.name}`} onPress={() => { onPick(recipe); close(); }}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
              <RecipeCover recipe={recipe} style={styles.cover} token={token} />
              <View style={styles.copy}>
                <Text numberOfLines={2} style={styles.name}>{recipe.name}</Text>
                <Text style={isReady ? styles.ready : styles.muted}>
                  {isReady ? "Everything on hand" : total > 0 ? `${available} of ${total} on hand` : recipe.timeMinutes ? `${recipe.timeMinutes} min` : " "}
                </Text>
                {assumed ? <Text style={styles.assumed}>{assumedStaplesText(assumed)}</Text> : null}
              </View>
              <View style={styles.add}>
                <SymbolView name={{ ios: "plus", android: "add", web: "add" }} tintColor={colors.plum} size={14} weight="bold" />
              </View>
            </Pressable>;
          })}
        </View> : null}
        {picks.latest?.nextCursor ? <Pressable accessibilityRole="button" disabled={picks.loadingMore} onPress={() => void picks.loadMore()} style={styles.more}>
          <Text style={styles.moreText}>{picks.loadingMore ? "Loading…" : "Show more recipes"}</Text>
        </Pressable> : null}
      </ScrollView>
    </View>}
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 12, padding: 16, paddingBottom: 40 },
  search: { flexDirection: "row" },
  chipScroller: { marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16 },
  simple: { alignItems: "center", backgroundColor: colors.mustardSoft, borderRadius: 24, flexDirection: "row", gap: 12, minHeight: 68, paddingHorizontal: 10, paddingVertical: 8 },
  simplePressed: { opacity: 0.7 },
  simpleTile: { alignItems: "center", backgroundColor: colors.mustard, borderRadius: 12, height: 56, justifyContent: "center", width: 56 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 68, paddingHorizontal: 10, paddingVertical: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { backgroundColor: colors.plumSoft },
  cover: { borderRadius: 12, height: 56, width: 56 },
  copy: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 16, fontWeight: "700" },
  muted: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  ready: { color: colors.primary, fontFamily: sansFont, fontSize: 13, fontWeight: "700" },
  assumed: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, lineHeight: 17 },
  add: { alignItems: "center", backgroundColor: colors.plumSoft, borderRadius: 17, height: 34, justifyContent: "center", width: 34 },
  more: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  moreText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
});
