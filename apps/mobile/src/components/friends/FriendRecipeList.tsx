import { isFriendRecipePage, type FriendRecipePage } from "@pantry/shared/friends";
import { assumedStaplesText } from "@pantry/shared/staples";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { postNoContent } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import RecipeCover from "@/components/RecipeCover";
import SearchField from "@/components/SearchField";
import { EmptyShelf } from "@/components/Shelf";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const EDGE = 20;
const GAP = 12;
const recipesOf = (page: FriendRecipePage) => page.recipes;

/** Friends' recipes with a search, from everyone or from one friend. */
export default function FriendRecipeList({ session, friendId, emptyBody, header, onRefresh }: {
  session: Session; friendId?: string; emptyBody: string; header?: ReactElement; onRefresh: () => Promise<void>;
}) {
  const { clearSession } = useAuth();
  const bottomSpace = useTabBarSpace();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - EDGE * 2 - GAP) / 2);
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search).trim();
  const path = `/api/friends/recipes?view=summary${friendId ? `&friendId=${encodeURIComponent(friendId)}` : ""}${query ? `&q=${encodeURIComponent(query)}` : ""}` as const;
  const list = usePagedList({ path, pageSize: 24, isPage: isFriendRecipePage, itemsOf: recipesOf, token: session.token, onUnauthorized: clearSession });
  const { isFetched, items, loading, error } = list;
  const hasMarkedSeen = useRef(false);
  const searchLabel = friendId ? "Search their recipes" : "Search recipes from friends";
  const isSearching = Boolean(search.trim() || query);

  useEffect(() => {
    // Opening any friend's recipes clears what is new, but only once they have loaded.
    if (!isFetched || hasMarkedSeen.current) return;
    hasMarkedSeen.current = true;
    postNoContent("/api/friends/seen", session.token).catch(() => undefined); // The dots stay until next time.
  }, [isFetched, session.token]);

  return <FlatList
    columnWrapperStyle={styles.columns}
    contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
    data={items}
    keyboardDismissMode="on-drag"
    keyboardShouldPersistTaps="handled"
    keyExtractor={(recipe) => recipe.id}
    numColumns={2}
    onEndReached={() => { void list.loadMore(); }}
    onEndReachedThreshold={1}
    onRefresh={() => { void Promise.all([list.pullToRefresh(), onRefresh()]); }}
    refreshing={list.refreshing}
    ListFooterComponent={list.loadingMore ? <ActivityIndicator accessibilityLabel="Loading more recipes" color={colors.primary} /> : undefined}
    ListHeaderComponent={<View style={styles.header}>
      {header}
      {items.length > 0 || isSearching ? <View style={styles.search}>
        <SearchField label={searchLabel} placeholder={searchLabel} value={search} onChange={setSearch} />
      </View> : null}
      {loading && items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading recipes" color={colors.primary} /> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>}
    ListEmptyComponent={!loading ? <EmptyShelf foods={["books", "jar"]}
      title={error ? "Recipes didn’t load" : isSearching ? "No matches" : "Nothing shared yet"}
      body={error ? "Pull down to try again." : isSearching ? "Try a recipe name or an ingredient." : emptyBody} /> : undefined}
    renderItem={({ item }) => {
      const { available, total, isReady, assumed } = item.availability;
      const from = [friendId ? null : `Shared by ${item.owner.name}`, item.isNew ? "New" : null].filter(Boolean).join(" · ");
      const time = item.timeMinutes ? `${item.timeMinutes} min` : null;
      return <Pressable accessibilityRole="button" accessibilityLabel={[`Open ${item.name}`, friendId ? null : `shared by ${item.owner.name}`, item.isNew ? "new" : null, time, isReady ? "Ready to cook" : null, assumedStaplesText(assumed)].filter(Boolean).join(", ")}
        onPress={() => router.push({ pathname: "/friends/recipes/[id]", params: { id: item.id } })}
        style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && styles.pressed]}>
        <RecipeCover recipe={item} token={session.token} style={{ borderRadius: 0, height: Math.round(cardWidth * 0.8), width: cardWidth }} />
        <View style={styles.cardBody}>
          {from || time ? <Text numberOfLines={1} style={styles.meta}>{from || time}</Text> : null}
          <Text numberOfLines={2} style={styles.name}>{item.name}</Text>
          <View style={styles.cardFoot}>
            {isReady ? <Text style={styles.ready}>Ready to cook</Text> : total > 0 ? <Text style={styles.onHand}>{available} of {total} on hand</Text> : null}
            {assumed ? <Text style={styles.assumed}>{assumedStaplesText(assumed)}</Text> : null}
          </View>
        </View>
      </Pressable>;
    }}
  />;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: EDGE, paddingTop: 18 },
  header: { gap: 16, marginBottom: 16 },
  search: { flexDirection: "row" },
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
