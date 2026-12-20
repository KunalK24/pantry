import { isPantryItem, isPantryPage, pantryLocations, type PantryItem, type PantryPage } from "@pantry/shared/pantry";
import { useCallback, useRef, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, deleteJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import AddPantryItemForm from "@/components/AddPantryItemForm";
import EditPantryItemForm from "@/components/EditPantryItemForm";
import ImportPantryItemsForm from "@/components/ImportPantryItemsForm";
import { useDebouncedValue, usePagedList } from "@/hooks/usePagedList";
import { formatPantryItemDescription } from "@/pantry/display";
import { localDateKey } from "@/recipes/cooking";
import { sansFont, serifFont } from "@/theme/typography";

const PAGE_SIZE = 50;
const itemsOf = (page: PantryPage) => page.items;

function expirationLabel(expiresOn: string) {
  const [year, month, day] = expiresOn.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(new Date(year, month - 1, day));
}

export default function PantryScreen({ session }: { session: Session }) {
  const { add } = useLocalSearchParams<{ add?: string }>();
  const { clearSession } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState<string | null>(null);
  const [expiryFilter, setExpiryFilter] = useState<"all" | "soon" | "expired">("all");
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [editingItem, setEditingItem] = useState<PantryItem | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingRef = useRef<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (add === "1") {
      setShowAddForm(true);
      router.setParams({ add: "" });
    }
  }, [add]));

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
    <SafeAreaView edges={["left", "right"]} style={styles.screen}>
      <SectionList
        contentContainerStyle={styles.content}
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
            <View style={styles.toolbar}>
              <Pressable accessibilityRole="button" accessibilityLabel="Add ingredient" disabled={itemBusy}
                onPress={() => { setNotice(null); setShowAddForm(true); }} style={styles.addAction}>
                <Text style={styles.addActionText}>Add item</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Import pantry items from photo" disabled={itemBusy}
                onPress={() => { setNotice(null); setShowImportForm(true); }} style={styles.secondaryAction}>
                <Text style={styles.secondaryActionText}>Import photo</Text>
              </Pressable>
            </View>
            <View style={styles.expandedSearch}>
                <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor="#526354" size={20} />
                <TextInput accessibilityLabel="Search pantry items" autoCorrect={false} onChangeText={setQuery}
                  placeholder="Find an ingredient" style={styles.search} value={query} />
                {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} style={styles.closeSearch}>
                  <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} tintColor="#526354" size={17} />
                </Pressable> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: locationFilter === null && expiryFilter === "all" }}
                onPress={() => { setLocationFilter(null); setExpiryFilter("all"); }} style={[styles.filter, locationFilter === null && expiryFilter === "all" && styles.activeFilter]}>
                <Text style={[styles.filterText, locationFilter === null && expiryFilter === "all" && styles.activeFilterText]}>All items</Text>
              </Pressable>
              {expiredCount > 0 ? <Pressable accessibilityRole="button" accessibilityState={{ selected: expiryFilter === "expired" }} onPress={() => { setExpiryFilter("expired"); setLocationFilter(null); }}
                style={[styles.filter, expiryFilter === "expired" && styles.activeFilter]}>
                <Text style={[styles.filterText, expiryFilter === "expired" && styles.activeFilterText]}>Expired ({expiredCount})</Text>
              </Pressable> : null}
              <Pressable accessibilityRole="button" accessibilityState={{ selected: expiryFilter === "soon" }} onPress={() => { setExpiryFilter("soon"); setLocationFilter(null); }}
                style={[styles.filter, expiryFilter === "soon" && styles.activeFilter]}>
                <Text style={[styles.filterText, expiryFilter === "soon" && styles.activeFilterText]}>Expiring soon</Text>
              </Pressable>
              {locations.map((location) => <Pressable key={location} accessibilityRole="button" accessibilityState={{ selected: locationFilter === location }}
                onPress={() => { setLocationFilter((current) => current === location ? null : location); setExpiryFilter("all"); }} style={[styles.filter, locationFilter === location && styles.activeFilter]}>
                <Text style={[styles.filterText, locationFilter === location && styles.activeFilterText]}>{location}</Text>
              </Pressable>)}
            </ScrollView>
            {expiryFilter === "expired" && expiredCount > 0 ? <Text style={styles.expiredHint}>Check the dates below. Edit an item or remove it if you no longer have it.</Text> : null}
            {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
            {loading ? <ActivityIndicator accessibilityLabel="Loading pantry" color="#35644f" /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={!loading && !error ? <Text style={styles.empty}>{counts?.total === 0 ? "Your pantry is empty. Add an item above or import a photo of your groceries to get cooking ideas." : "No pantry items match these filters."}</Text> : undefined}
        renderSectionHeader={({ section }) => <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <View style={styles.sectionRule} />
        </View>}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <View style={styles.itemCopy}>
              <Text style={styles.itemName} numberOfLines={2}>
                {formatPantryItemDescription(item)}
              </Text>
              {item.expiresOn && item.expiresOn <= cutoffKey ? <View style={styles.itemMetaRow}><Text style={[
                  styles.itemExpiry, item.expiresOn < todayKey ? styles.expired : styles.expiringSoon,
                ]}>
                  {item.expiresOn < todayKey ? "Expired" : "Expires"} {expirationLabel(item.expiresOn)}
                </Text></View> : null}
            </View>
            <View style={styles.itemActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} disabled={itemBusy}
                onPress={() => openEdit(item)} style={styles.itemAction}>
                {expiryFilter === "expired" ? <Text style={styles.itemActionText}>Edit</Text> : <SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} tintColor="#35644f" size={21} />}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`} disabled={itemBusy}
                onPress={() => confirmDelete(item)} style={styles.itemAction}>
                {deletingId === item.id ? <ActivityIndicator color="#a12f2f" size="small" /> :
                  expiryFilter === "expired" ? <Text style={styles.removeActionText}>Remove</Text> : <SymbolView name={{ ios: "trash", android: "delete", web: "delete" }} tintColor="#a12f2f" size={21} />}
              </Pressable>
            </View>
          </View>
        )}
      />
      <Modal visible={showAddForm || showImportForm} animationType="slide" presentationStyle="fullScreen"
        onRequestClose={() => { setShowAddForm(false); setShowImportForm(false); }}>
        <SafeAreaView style={styles.actionModalScreen}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalScreen}>
            <ScrollView contentContainerStyle={styles.actionModalContent} keyboardShouldPersistTaps="handled">
              <Pressable accessibilityRole="button" accessibilityLabel="Close pantry form"
                onPress={() => { setShowAddForm(false); setShowImportForm(false); }} style={styles.actionBack}>
                <Text style={styles.actionBackText}>Done</Text>
              </Pressable>
              <Text style={styles.actionTitle}>{showAddForm ? "Add pantry item" : "Import photo"}</Text>
              {showAddForm ? <AddPantryItemForm
                token={session.token}
                onUnauthorized={clearSession}
                onCreated={(created, addAnother) => {
                  if (!addAnother) setShowAddForm(false);
                  setNotice(`${created.name} added to your pantry.`);
                  void refresh();
                }}
              /> : null}
              {showImportForm ? <ImportPantryItemsForm
                token={session.token}
                onUnauthorized={clearSession}
                onCreated={() => { void refresh(); }}
              /> : null}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      <Modal visible={editingItem !== null} animationType="fade" transparent
        onRequestClose={() => { if (!editSubmitting) setEditingItem(null); }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalScreen}>
          <View style={styles.modalOverlay}>
            <View accessibilityViewIsModal style={styles.modalDialog}>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  header: { gap: 12, marginBottom: 12 },
  toolbar: { alignItems: "center", flexDirection: "row", justifyContent: "flex-start", gap: 10 },
  iconButton: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, justifyContent: "center", minHeight: 46, minWidth: 46 },
  secondaryAction: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, justifyContent: "center", minHeight: 46, paddingHorizontal: 11 },
  secondaryActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  expandedSearch: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 46, paddingLeft: 12, paddingRight: 4 },
  search: { color: "#1e3325", flex: 1, fontFamily: sansFont, fontSize: 16, minHeight: 44, minWidth: 0, paddingVertical: 0 },
  closeSearch: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 32 },
  filters: { gap: 8, paddingVertical: 2 },
  filter: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, justifyContent: "center", minHeight: 40, paddingHorizontal: 13 },
  activeFilter: { backgroundColor: "#35644f", borderColor: "#35644f" },
  filterText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  activeFilterText: { color: "#ffffff" },
  addAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 12, justifyContent: "center", minHeight: 46, paddingHorizontal: 11 },
  addActionText: { color: "#ffffff", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  expiredHint: { color: "#7b4338", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  notice: { color: "#244c38", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  empty: { color: "#465a4d", fontFamily: sansFont, fontSize: 17, paddingVertical: 20 },
  sectionHeader: { alignItems: "center", flexDirection: "row", gap: 8, marginBottom: 10, marginTop: 14 },
  sectionTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 21, fontWeight: "700" },
  sectionRule: { backgroundColor: "#dce3d9", flex: 1, height: 1 },
  item: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e5e1d8", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 8, marginBottom: 10, minHeight: 70, paddingLeft: 14, paddingRight: 6, paddingVertical: 8 },
  itemCopy: { flex: 1, gap: 3, minWidth: 0 },
  itemName: { color: "#24342b", fontFamily: serifFont, fontSize: 18, fontWeight: "700", lineHeight: 22 },
  itemActions: { flexDirection: "row", gap: 0 },
  itemAction: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  itemActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700", paddingHorizontal: 4 },
  removeActionText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 14, fontWeight: "700", paddingHorizontal: 4 },
  itemMetaRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 6 },
  itemExpiry: { borderRadius: 6, fontFamily: sansFont, fontSize: 12, fontWeight: "700", overflow: "hidden", paddingHorizontal: 6, paddingVertical: 2 },
  expired: { backgroundColor: "#f8e9e5", color: "#9b4f40" },
  expiringSoon: { backgroundColor: "#fff3df", color: "#946326" },
  modalScreen: { flex: 1 },
  actionModalScreen: { backgroundColor: "#f7f6f1", flex: 1 },
  actionModalContent: { gap: 10, padding: 20, paddingBottom: 40 },
  actionBack: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  actionBackText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  actionTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 32, fontWeight: "700" },
  modalOverlay: { alignItems: "center", backgroundColor: "rgba(25, 39, 30, 0.45)", flex: 1, justifyContent: "center", padding: 20 },
  modalDialog: { backgroundColor: "#ffffff", borderRadius: 16, maxHeight: "88%", maxWidth: 520, overflow: "hidden", width: "100%" },
});
