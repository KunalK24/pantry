import { isSharedRecipesResponse } from "@pantry/shared/friends";
import { isRecipeSummaryPage, type RecipeSummary } from "@pantry/shared/recipe";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, FlatList, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, patchJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import RecipeCover from "@/components/RecipeCover";
import ScreenHeader from "@/components/ScreenHeader";
import SearchField from "@/components/SearchField";
import { EmptyShelf } from "@/components/Shelf";
import { FormButton } from "@/components/ui/form";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { leaveFriendsScreen } from "@/navigation/back";
import { recipeListPath, recipesOf } from "@/recipes/recipe";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** Your recipes, each with a switch for whether friends see it. */
export default function ShareRecipesScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState("");
  const path = recipeListPath({ query: useDebouncedValue(search) });
  const list = usePagedList({ path, pageSize: 40, isPage: isRecipeSummaryPage, itemsOf: recipesOf, token: session.token, onUnauthorized: clearSession });
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());

  const mark = (id: string, isShared: boolean) => list.updatePages((page) => ({
    ...page, recipes: page.recipes.map((recipe) => recipe.id === id ? { ...recipe, isShared } : recipe),
  }));

  async function change({ id }: RecipeSummary, isShared: boolean) {
    setPendingIds((current) => new Set(current).add(id));
    mark(id, isShared);
    try {
      await patchJson("/api/friends/shared", { recipeIds: [id], isShared }, isSharedRecipesResponse, session.token);
    } catch (caught) {
      mark(id, !isShared);
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Sharing didn’t change", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  const hasNone = !search && !list.loading && !list.error && list.items.length === 0;
  return <View style={styles.screen}>
    <Stack.Screen options={{ statusBarStyle: "light" }} />
    <ScreenHeader tone="recipes" foods={["books", "bowl"]} title="Share recipes" onBack={leaveFriendsScreen} />
    <FlatList
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]}
      data={list.items}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      keyExtractor={(recipe) => recipe.id}
      onEndReached={() => { void list.loadMore(); }}
      onEndReachedThreshold={1}
      ListHeaderComponent={<View style={styles.header}>
        <Text style={styles.intro}>Friends see only the recipes you turn on, and can save their own copy. Your pantry, plans and lists stay private.</Text>
        {hasNone ? null : <View style={styles.search}><SearchField label="Search your recipes" placeholder="Search your recipes" value={search} onChange={setSearch} /></View>}
        {list.error ? <Text accessibilityRole="alert" style={styles.error}>{list.error}</Text> : null}
        {list.loading && list.items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
      </View>}
      ListEmptyComponent={list.loading || list.error ? undefined : hasNone
        ? <EmptyShelf foods={["books", "bowl", "basil"]} title="No recipes to share yet" body="Add a recipe to your book first.">
          <View style={styles.emptyAction}><FormButton label="Open recipe book" onPress={() => router.dismissTo("/recipes")} /></View>
        </EmptyShelf>
        : <Text style={styles.intro}>No recipes match that search.</Text>}
      ListFooterComponent={list.loadingMore ? <ActivityIndicator accessibilityLabel="Loading more recipes" color={colors.primary} style={styles.more} /> : undefined}
      renderItem={({ item }) => <View style={styles.row}>
        <RecipeCover recipe={item} token={session.token} style={{ borderRadius: 12, height: 54, width: 54 }} />
        <Text style={styles.name}>{item.name}</Text>
        <Switch accessibilityLabel={`Show ${item.name} to friends`} disabled={pendingIds.has(item.id)} onValueChange={(value) => void change(item, value)} style={styles.switch}
          trackColor={{ true: colors.primary }} value={item.isShared ?? false} />
      </View>}
    />
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18 },
  header: { gap: 14, marginBottom: 10 },
  intro: { color: "#425347", fontFamily: sansFont, fontSize: 15, lineHeight: 22 },
  search: { flexDirection: "row" },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  switch: { alignSelf: "center" }, // It aligns itself to the top otherwise.
  row: { alignItems: "center", borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: 14, paddingVertical: 10 },
  name: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "700", lineHeight: 21 },
  emptyAction: { marginTop: 10 },
  more: { paddingVertical: 14 },
});
