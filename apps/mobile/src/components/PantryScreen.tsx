import { isPantryItem, isPantryPage, pantryLocations, type PantryItem, type PantryPage } from "@pantry/shared/pantry";
import { useRef, useState } from "react";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, SectionList, StyleSheet, Text, View } from "react-native";

import { ApiError, deleteJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import AddPantryItemForm from "@/components/AddPantryItemForm";
import EditPantryItemForm from "@/components/EditPantryItemForm";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import ImportPantryItemsForm from "@/components/ImportPantryItemsForm";
import { SheetHeader } from "@/components/ui/form";
import SwipeRow from "@/components/ui/SwipeRow";
import SearchField from "@/components/SearchField";
import { ActiveFilters, FilterButton, FilterChip, FilterGroup, FilterSheet, filterStyles } from "@/components/ui/filters";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatPantryItemDescription } from "@/pantry/display";
import { localDateKey } from "@/recipes/cooking";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const PAGE_SIZE = 50;
const itemsOf = (page: PantryPage) => page.items;

function expirationLabel(expiresOn: string) {
  const [year, month, day] = expiresOn.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

/** Asks the stock list to open its add or photo-import form. `at` makes a repeated request distinct. */
type ExpiryFilter = "all" | "soon" | "expired";

export type StockFormRequest = { kind: "add" | "import"; at: number };

export default function PantryScreen({ session, formRequest }: { session: Session; formRequest: StockFormRequest | null }) {
  const { clearSession } = useAuth();
  const bottomSpace = useTabBarSpace();
  const [actionError, setActionError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState<string | null>(null);
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>("all");
  const [draftFilters, setDraftFilters] = useState<{ location: string | null; expiry: ExpiryFilter } | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [editingItem, setEditingItem] = useState<PantryItem | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingRef = useRef<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Opening a requested form while rendering, rather than in an effect, avoids an extra render pass.
  const [handledRequest, setHandledRequest] = useState<number | null>(null);
  if (formRequest && handledRequest !== formRequest.at) {
    setHandledRequest(formRequest.at);
    setNotice(null);
    setEditingItem(null);
    setShowAddForm(formRequest.kind === "add");
    setShowImportForm(formRequest.kind === "import");
  }

  const today = new Date();
  const todayKey = localDateKey(today);
  const cutoffKey = localDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3));
  const search = useDebouncedValue(query).trim();
  const path = `/api/pantry-items?view=page&today=${todayKey}${search ? `&q=${encodeURIComponent(search)}` : ""}${
    locationFilter ? `&location=${encodeURIComponent(locationFilter)}` : ""}${expiryFilter === "all" ? "" : `&expiry=${expiryFilter}`}` as const;
  const list = usePagedList({ path, pageSize: PAGE_SIZE, isPage: isPantryPage, itemsOf, token: session.token, onUnauthorized: clearSession });
  const { items, loading, refresh } = list;
  const error = actionError ?? list.error;
  const counts = list.latest?.counts;

  function openEdit(item: PantryItem) {
    if (loading || editingItem || deletingId || showAddForm || showImportForm) return;
    setActionError(null);
    setNotice(null);
    setEditSubmitting(false);
    setEditingItem(item);
  }

  async function deleteItem(item: PantryItem) {
    if (deletingRef.current !== null) return;
    deletingRef.current = item.id;
    setDeletingId(item.id);
    setActionError(null);
    setNotice(null);
    try {
      await deleteJson(`/api/pantry-items/${item.id}`, isPantryItem, session.token);
      list.updatePages((page) => ({ ...page, items: page.items.filter(({ id }) => id !== item.id) }));
      setNotice(`${item.name} deleted from your pantry.`);
      void refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setNotice(`${item.name} is no longer in your pantry.`);
        void refresh();
      } else {
        setActionError(caught instanceof Error ? caught.message : "Unable to delete this item.");
      }
    } finally {
      deletingRef.current = null;
      setDeletingId(null);
    }
  }

  function openItemMenu(item: PantryItem) {
    if (itemBusy) return;
    showActionMenu(item.name, [
      { label: "Edit", onPress: () => openEdit(item) },
      { label: "Delete", destructive: true, onPress: () => confirmDelete(item) },
    ]);
  }

  function confirmDelete(item: PantryItem) {
    if (loading || editingItem || deletingId || showAddForm || showImportForm) return;
    Alert.alert("Delete pantry item?", `Delete ${item.name} from your pantry?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => { void deleteItem(item); } },
    ]);
  }

  const locations = Object.keys(counts?.byLocation ?? {}).sort((left, right) => {
    const rank = (location: string) => {
      const index = pantryLocations.findIndex((known) => known === location);
      return index < 0 ? pantryLocations.length : index;
    };
    return rank(left) - rank(right) || left.localeCompare(right);
  });
  const expiredCount = counts?.expired ?? 0;
  // Items arrive grouped by location, so sections only need to be split where it changes.
  const sections: { title: string; data: PantryItem[] }[] = [];
  for (const item of items) {
    const title = item.location || "No location";
    if (sections.at(-1)?.title !== title) sections.push({ title, data: [] });
    sections.at(-1)?.data.push(item);
  }
  const itemBusy = loading || showAddForm || showImportForm || editingItem !== null || deletingId !== null;

  return (
    <View style={styles.screen}>
      <SectionList
        contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
        keyboardDismissMode="on-drag"
        sections={sections}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        onRefresh={() => void refresh()}
        refreshing={loading && !list.isStale}
        onEndReached={() => { void list.loadMore(); }}
        onEndReachedThreshold={1}
        ListFooterComponent={list.loadingMore ? <ActivityIndicator accessibilityLabel="Loading more pantry items" color="#35644f" /> : undefined}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={filterStyles.searchRow}>
              <SearchField label="Search pantry items" placeholder="Find Ingredients" value={query} onChange={setQuery} />
              <FilterButton activeCount={(locationFilter ? 1 : 0) + (expiryFilter === "all" ? 0 : 1)}
                onPress={() => setDraftFilters({ location: locationFilter, expiry: expiryFilter })} />
            </View>
            {locationFilter || expiryFilter !== "all" ? <ActiveFilters>
              {expiryFilter !== "all" ? <FilterChip label={expiryFilter === "soon" ? "Use soon" : "Expired"} selected icon="close" onPress={() => setExpiryFilter("all")} /> : null}
              {locationFilter ? <FilterChip label={locationFilter} selected icon="close" onPress={() => setLocationFilter(null)} /> : null}
            </ActiveFilters> : null}
            {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
            {loading && items.length === 0 ? <ActivityIndicator accessibilityLabel="Loading pantry" color={colors.primary} /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={!loading && !error ? <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{counts?.total === 0 ? "Your pantry is empty" : "Nothing here"}</Text>
          <Text style={styles.emptyBody}>{counts?.total === 0 ? "Tap + to add an item or snap a photo of your groceries." : "Try a different search or filter."}</Text>
        </View> : undefined}
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
        renderItem={({ item }) => {
          const expired = item.expiresOn !== null && item.expiresOn < todayKey;
          const soon = item.expiresOn !== null && item.expiresOn <= cutoffKey;
          return <SwipeRow disabled={itemBusy} style={styles.itemFrame}
            actions={[{ label: "Delete", icon: { ios: "trash", android: "delete", web: "delete" }, onPress: () => confirmDelete(item) }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={formatPantryItemDescription(item)}
            accessibilityHint="Opens the item to edit. Swipe left to delete, or touch and hold for more options."
            accessibilityActions={[{ name: "delete", label: "Delete" }]}
            onAccessibilityAction={(event) => { if (event.nativeEvent.actionName === "delete") confirmDelete(item); }}
            disabled={itemBusy} onLongPress={() => openItemMenu(item)} onPress={() => openEdit(item)}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}>
            <Text style={styles.itemName} numberOfLines={2}>{formatPantryItemDescription(item)}</Text>
            {deletingId === item.id ? <ActivityIndicator color={colors.danger} size="small" /> :
              soon && item.expiresOn ? <Text style={[styles.itemExpiry, expired ? styles.expired : styles.expiringSoon]}>
                {expired ? "Expired" : expirationLabel(item.expiresOn)}
              </Text> : null}
            <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor="#b4bcb5" size={13} weight="semibold" />
          </Pressable>
          </SwipeRow>;
        }}
      />
      <FilterSheet visible={draftFilters !== null} applyLabel="Show items" onClose={() => setDraftFilters(null)}
        onReset={() => setDraftFilters({ location: null, expiry: "all" })}
        onApply={() => { if (draftFilters) { setLocationFilter(draftFilters.location); setExpiryFilter(draftFilters.expiry); } setDraftFilters(null); }}>
        <FilterGroup label="Expiry">
          {(["soon", "expired"] as const).map((expiry) => <FilterChip key={expiry} selected={draftFilters?.expiry === expiry}
            label={expiry === "soon" ? "Use soon" : `Expired${expiredCount ? ` · ${expiredCount}` : ""}`}
            onPress={() => setDraftFilters((draft) => draft && { ...draft, expiry: draft.expiry === expiry ? "all" : expiry })} />)}
        </FilterGroup>
        {locations.length ? <FilterGroup label="Location">
          {locations.map((location) => <FilterChip key={location} label={location} selected={draftFilters?.location === location}
            onPress={() => setDraftFilters((draft) => draft && { ...draft, location: draft.location === location ? null : location })} />)}
        </FilterGroup> : null}
      </FilterSheet>
      <Modal visible={showAddForm || showImportForm} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { setShowAddForm(false); setShowImportForm(false); }}>
        <View style={styles.sheet}>
          {showAddForm ? <AddPantryItemForm
            token={session.token}
            onClose={() => setShowAddForm(false)}
            onUnauthorized={clearSession}
            onCreated={(created, addAnother) => {
              if (!addAnother) setShowAddForm(false);
              setNotice(`${created.name} added to your pantry.`);
              void refresh();
            }}
          /> : null}
          {showImportForm ? <>
            <SheetHeader title="Import from photo"
              left={{ label: "Done", accessibilityLabel: "Close pantry form", onPress: () => setShowImportForm(false) }} />
            <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
              <ImportPantryItemsForm
                token={session.token}
                onUnauthorized={clearSession}
                onCreated={() => { void refresh(); }}
              />
            </ScrollView>
          </> : null}
        </View>
      </Modal>
      <Modal visible={editingItem !== null} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { if (!editSubmitting) setEditingItem(null); }}>
        <View style={styles.sheet}>
          {editingItem ? <EditPantryItemForm
            key={editingItem.id}
            item={editingItem}
            token={session.token}
            onSubmittingChange={setEditSubmitting}
            onCancel={() => setEditingItem(null)}
            onUnauthorized={clearSession}
            onMissing={() => {
              setEditingItem(null);
              setNotice("This item is no longer in your pantry.");
              void refresh();
            }}
            onSaved={(saved) => {
              list.updatePages((page) => ({ ...page, items: page.items.map((item) => item.id === saved.id ? saved : item) }));
              setEditingItem(null);
              setNotice(`${saved.name} updated.`);
              void refresh();
            }}
          /> : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 4 },
  header: { gap: 10, marginBottom: 4 },
  notice: { color: colors.primary, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  empty: { alignItems: "center", gap: 6, paddingHorizontal: 20, paddingVertical: 48 },
  emptyTitle: { color: colors.text, fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  emptyBody: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21, textAlign: "center" },
  sectionTitle: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "700", letterSpacing: 0.4, marginBottom: 8, marginTop: 18, textTransform: "uppercase" },
  // The swipe frame clips to the card's shape so the Delete button stays inside it.
  itemFrame: { borderRadius: 16, marginBottom: 8 },
  item: {
    alignItems: "center", backgroundColor: colors.surface, flexDirection: "row", gap: 10, minHeight: 56,
    paddingHorizontal: 16, paddingVertical: 12,
  },
  itemPressed: { opacity: 0.7 },
  itemName: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, lineHeight: 21 },
  itemExpiry: { borderRadius: 6, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 7, paddingVertical: 3 },
  expired: { backgroundColor: colors.dangerSoft, color: "#9b4f40" },
  expiringSoon: { backgroundColor: colors.warningSoft, color: colors.warning },
  sheet: { backgroundColor: colors.background, flex: 1, paddingTop: 8 },
  sheetContent: { gap: 12, padding: 16, paddingBottom: 40 },
});
