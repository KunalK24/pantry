import { MAX_GROCERY_RECIPES, type GroceryList } from "@pantry/shared/grocery";
import { isRecipeDetail, isRecipeSummaryPage, isSafeRecipeId } from "@pantry/shared/recipe";
import { useEffect, useState } from "react";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { getJson } from "@/api/client";
import LoadingEllipsis from "@/components/grocery/LoadingEllipsis";
import { styles } from "@/components/grocery/styles";
import RecipeCover from "@/components/RecipeCover";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { recipeListPath, recipesOf } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const PAGE_SIZE = 20;

/** Search recipes and set how many batches of each the list shops for. */
export default function GroceryRecipeSection({ list, token, initialRecipeId, disabled, pendingSourceKey, onAdd, onRemove, onUnauthorized }: {
  list: GroceryList;
  token: string;
  /** A recipe chosen on another screen, shown first. */
  initialRecipeId?: string;
  disabled: boolean;
  pendingSourceKey: string | null;
  onAdd: (recipeId: string) => Promise<boolean>;
  onRemove: (recipeId: string) => Promise<boolean>;
  onUnauthorized: () => void;
}) {
  const [query, setQuery] = useState("");
  const recipes = usePagedList({
    path: recipeListPath({ query: useDebouncedValue(query) }), pageSize: PAGE_SIZE, isPage: isRecipeSummaryPage,
    itemsOf: recipesOf, token, onUnauthorized,
  });
  const isFull = list.recipes.length >= MAX_GROCERY_RECIPES;

  useEffect(() => {
    if (!initialRecipeId || !isSafeRecipeId(initialRecipeId)) return;
    let active = true;
    // If this fails, the recipe can still be found with search.
    getJson(`/api/recipes/${initialRecipeId}`, isRecipeDetail, token)
      .then((recipe) => { if (active) setQuery((current) => current || recipe.name); }, () => {});
    return () => { active = false; };
  }, [initialRecipeId, token]);

  async function change(save: Promise<boolean>) {
    // A failed change can mean that a shown recipe no longer exists.
    if (!await save) void recipes.refresh();
  }

  return <View style={local.body}>
    <View style={local.search}>
      <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor={colors.textMuted} size={16} weight="medium" />
      <TextInput accessibilityLabel="Search recipes to add" autoCorrect={false} clearButtonMode="while-editing" onChangeText={setQuery}
        placeholder="Search Recipes" placeholderTextColor={colors.textMuted} returnKeyType="search" style={local.searchInput} value={query} />
    </View>
    {recipes.loading && (recipes.items.length === 0 || recipes.isStale) ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
    {recipes.error ? <Text accessibilityRole="alert" style={styles.error}>{recipes.error}</Text> : null}
    {recipes.error ? <Pressable accessibilityRole="button" disabled={recipes.loading} onPress={() => void recipes.refresh()} style={styles.secondary}>
      <Text style={styles.secondaryText}>Retry recipes</Text>
    </Pressable> : null}
    {!recipes.loading && !recipes.error && recipes.items.length === 0 ? <Text style={styles.muted}>No recipes match.</Text> : null}
    {recipes.items.length ? <View style={local.card}>{recipes.items.map((recipe, index) => {
      const entries = list.recipes.filter((entry) => entry.recipeId === recipe.id);
      const canRemove = entries.some((entry) => entry.source === "MANUAL");
      return <View key={recipe.id} style={[local.row, index > 0 && local.divider]}>
        <RecipeCover recipe={recipe} style={local.cover} token={token} />
        <Text numberOfLines={2} style={local.name}>{recipe.name}</Text>
        {pendingSourceKey === `recipe:${recipe.id}` ? <View style={styles.portionControls}><LoadingEllipsis /></View> : entries.length === 0 ? <Pressable
          accessibilityRole="button" accessibilityLabel={`Add ${recipe.name} to grocery list`}
          disabled={disabled || isFull} onPress={() => void change(onAdd(recipe.id))} style={[local.add, (disabled || isFull) && styles.disabled]}>
          <Text style={local.addText}>Add</Text>
        </Pressable> : <View style={styles.portionControls}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove one recipe batch of ${recipe.name}`} disabled={disabled || !canRemove}
            onPress={() => void change(onRemove(recipe.id))} style={styles.portionButton}>
            <Text style={[styles.portionMinus, !canRemove && styles.portionDisabled]}>−</Text>
          </Pressable>
          <Text accessibilityLabel={`${entries.length} recipe ${entries.length === 1 ? "batch" : "batches"}`} style={styles.portionCount}>{entries.length}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Add another recipe batch of ${recipe.name}`} disabled={disabled || isFull}
            onPress={() => void change(onAdd(recipe.id))} style={styles.portionButton}>
            <Text style={styles.portionPlus}>+</Text>
          </Pressable>
        </View>}
      </View>;
    })}</View> : null}
    {recipes.latest?.nextCursor && !recipes.isStale ? <Pressable accessibilityRole="button" disabled={recipes.loadingMore} onPress={() => void recipes.loadMore()} style={styles.secondary}>
      <Text style={styles.secondaryText}>{recipes.loadingMore ? "Loading…" : "Show more recipes"}</Text>
    </Pressable> : null}
  </View>;
}

const local = StyleSheet.create({
  body: { gap: 12 },
  search: {
    alignItems: "center", backgroundColor: colors.surface, borderRadius: 12, flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 12,
  },
  searchInput: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, paddingVertical: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 16, overflow: "hidden" },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 68, paddingHorizontal: 10, paddingVertical: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  cover: { borderRadius: 10, height: 48, width: 48 },
  name: { color: colors.text, flex: 1, fontFamily: serifFont, fontSize: 16, fontWeight: "700" },
  add: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 16, justifyContent: "center", minHeight: 32, paddingHorizontal: 16 },
  addText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
});
