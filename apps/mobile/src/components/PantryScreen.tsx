import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, deleteJson, getJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import AddPantryItemForm from "@/components/AddPantryItemForm";
import EditPantryItemForm from "@/components/EditPantryItemForm";
import ImportPantryItemsForm from "@/components/ImportPantryItemsForm";
import { isPantryItem, isPantryResponse, type PantryItem } from "@/pantry/item";

export default function PantryScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [items, setItems] = useState<PantryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState<string | null>(null);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [showAddOptions, setShowAddOptions] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [editingItem, setEditingItem] = useState<PantryItem | null>(null);
  const [openingEditId, setOpeningEditId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deletingRef = useRef<string | null>(null);
  const listRef = useRef<FlatList<PantryItem>>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getJson("/api/pantry-items", isPantryResponse, session.token).then(
      (result) => {
        if (!active) return;
        setItems(result.items);
        setError(null);
        setLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) {
          clearSession();
          return;
        }
        setError(caught instanceof Error ? caught.message : "Unable to load pantry items.");
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, session.token]);

  async function refresh() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getJson("/api/pantry-items", isPantryResponse, session.token);
      setItems(result.items);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
        return;
      }
      setError(caught instanceof Error ? caught.message : "Unable to load pantry items.");
    } finally {
      setLoading(false);
    }
  }

  async function openEdit(item: PantryItem) {
    if (openingEditId || editingItem || deletingId || showAddForm || showImportForm) return;
    setOpeningEditId(item.id);
    setError(null);
    setNotice(null);
    try {
      const fresh = await getJson(`/api/pantry-items/${item.id}`, isPantryItem, session.token);
      setEditingItem(fresh);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setNotice(`${item.name} is no longer in your pantry.`);
        void refresh();
      } else {
        setError(caught instanceof Error ? caught.message : "Unable to load this item.");
      }
    } finally {
      setOpeningEditId(null);
    }
  }

  async function deleteItem(item: PantryItem) {
    if (deletingRef.current !== null) return;
    deletingRef.current = item.id;
    setDeletingId(item.id);
    setError(null);
    setNotice(null);
    try {
      await deleteJson(`/api/pantry-items/${item.id}`, isPantryItem, session.token);
      setItems((current) => current.filter((currentItem) => currentItem.id !== item.id));
      setNotice(`${item.name} deleted from your pantry.`);
      void refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setNotice(`${item.name} is no longer in your pantry.`);
        void refresh();
      } else {
        setError(caught instanceof Error ? caught.message : "Unable to delete this item.");
      }
    } finally {
      deletingRef.current = null;
      setDeletingId(null);
    }
  }

  function confirmDelete(item: PantryItem) {
    if (loading || editingItem || openingEditId || deletingId || showAddForm || showImportForm) return;
    Alert.alert("Delete pantry item?", `Delete ${item.name} from your pantry?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => { void deleteItem(item); } },
    ]);
  }

  const locations = [...new Set(items.map((item) => item.location).filter((location): location is string => Boolean(location)))].sort();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const expiryCutoff = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
  const cutoffKey = `${expiryCutoff.getFullYear()}-${String(expiryCutoff.getMonth() + 1).padStart(2, "0")}-${String(expiryCutoff.getDate()).padStart(2, "0")}`;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleItems = items.filter((item) =>
    (!normalizedQuery || item.name.toLocaleLowerCase().includes(normalizedQuery)) &&
    (!locationFilter || item.location === locationFilter) &&
    (!expiringOnly || (item.expiresOn !== null && item.expiresOn <= cutoffKey)),
  );
  const itemBusy = loading || showAddForm || showImportForm || editingItem !== null || openingEditId !== null || deletingId !== null;

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
      <FlatList
        ref={listRef}
        contentContainerStyle={styles.content}
        data={visibleItems}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        onRefresh={() => void refresh()}
        refreshing={loading}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAddOptions }} disabled={itemBusy}
                onPress={() => setShowAddOptions((shown) => !shown)} style={styles.addAction}>
                <Text style={styles.addActionText}>+ Add item</Text>
              </Pressable>
            </View>
            {showAddOptions ? <View style={styles.addOptions}>
              <Pressable accessibilityRole="button" onPress={() => { setNotice(null); setShowAddOptions(false); setShowAddForm(true); }} style={styles.option}>
                <Text style={styles.optionTitle}>Enter manually</Text><Text style={styles.optionHint}>Name, amount, location, and expiration</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setNotice(null); setShowAddOptions(false); setShowImportForm(true); }} style={styles.option}>
                <Text style={styles.optionTitle}>Import a photo</Text><Text style={styles.optionHint}>Review items detected in an image</Text>
              </Pressable>
            </View> : null}
            <TextInput accessibilityLabel="Search pantry items" autoCorrect={false} onChangeText={setQuery}
              placeholder="Search pantry items" style={styles.search} value={query} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: locationFilter === null && !expiringOnly }}
                onPress={() => { setLocationFilter(null); setExpiringOnly(false); }} style={[styles.filter, locationFilter === null && !expiringOnly && styles.activeFilter]}>
                <Text style={[styles.filterText, locationFilter === null && !expiringOnly && styles.activeFilterText]}>All</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: expiringOnly }} onPress={() => setExpiringOnly((value) => !value)}
                style={[styles.filter, expiringOnly && styles.activeFilter]}>
                <Text style={[styles.filterText, expiringOnly && styles.activeFilterText]}>Expiring soon</Text>
              </Pressable>
              {locations.map((location) => <Pressable key={location} accessibilityRole="button" accessibilityState={{ selected: locationFilter === location }}
                onPress={() => setLocationFilter((current) => current === location ? null : location)} style={[styles.filter, locationFilter === location && styles.activeFilter]}>
                <Text style={[styles.filterText, locationFilter === location && styles.activeFilterText]}>{location}</Text>
              </Pressable>)}
            </ScrollView>
            <Text style={styles.count}>{visibleItems.length} {visibleItems.length === 1 ? "item" : "items"}</Text>
            {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
            {loading ? <ActivityIndicator accessibilityLabel="Loading pantry" color="#35644f" /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {showAddForm ? (
              <AddPantryItemForm
                token={session.token}
                onCancel={() => setShowAddForm(false)}
                onUnauthorized={clearSession}
                onCreated={(created) => {
                  setItems((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)));
                  setShowAddForm(false);
                  setNotice(`${created.name} added to your pantry.`);
                  void refresh();
                }}
              />
            ) : null}
            {showImportForm ? <ImportPantryItemsForm
              token={session.token}
              onCancel={() => setShowImportForm(false)}
              onUnauthorized={clearSession}
              onCreated={(created) => {
                setItems((current) => [...current, ...created].sort((a, b) => a.name.localeCompare(b.name)));
                void refresh();
              }}
            /> : null}
            {editingItem ? (
              <EditPantryItemForm
                key={editingItem.id}
                item={editingItem}
                token={session.token}
                onCancel={() => setEditingItem(null)}
                onUnauthorized={clearSession}
                onMissing={() => {
                  setEditingItem(null);
                  setNotice("This item is no longer in your pantry.");
                  void refresh();
                }}
                onSaved={(saved) => {
                  setItems((current) => current.map((item) => item.id === saved.id ? saved : item)
                    .sort((a, b) => a.name.localeCompare(b.name)));
                  setEditingItem(null);
                  setNotice(`${saved.name} updated.`);
                  void refresh();
                }}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={!loading && !error ? <Text style={styles.empty}>{items.length === 0 ? "Your pantry is empty. Add an item to get started." : "No items match these filters."}</Text> : undefined}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${[item.quantity, item.unit].filter(Boolean).join(" ") || "quantity not set"}. Show details`}
              accessibilityState={{ expanded: expandedId === item.id }} onPress={() => setExpandedId((current) => current === item.id ? null : item.id)} style={styles.itemSummary}>
              <View style={styles.itemMain}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemDetail}>{[item.quantity, item.unit].filter(Boolean).join(" ") || "Amount not set"}{item.location ? ` · ${item.location}` : ""}</Text>
              </View>
              <Text style={styles.chevron}>{expandedId === item.id ? "⌃" : "⌄"}</Text>
            </Pressable>
            {item.expiresOn ? <Text style={[styles.expiry, item.expiresOn <= cutoffKey && styles.expirySoon]}>
              {item.expiresOn < todayKey ? "Expired" : "Expires"} {item.expiresOn}
            </Text> : null}
            {expandedId === item.id ? <View style={styles.itemActions}>
              {item.brand ? <Text style={styles.expandedDetail}>Brand: {item.brand}</Text> : null}
              {item.modifiers.length > 0 ? <Text style={styles.expandedDetail}>Details: {item.modifiers.join(", ")}</Text> : null}
              {item.packageQuantity || item.packageUnit ? <Text style={styles.expandedDetail}>Package: {[item.packageQuantity, item.packageUnit].filter(Boolean).join(" ")}</Text> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} disabled={itemBusy}
                onPress={() => void openEdit(item)} style={styles.itemAction}>
                <Text style={styles.actionText}>{openingEditId === item.id ? "Opening…" : "Edit item"}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`} disabled={itemBusy}
                onPress={() => confirmDelete(item)} style={styles.itemAction}>
                <Text style={styles.deleteText}>{deletingId === item.id ? "Deleting…" : "Delete"}</Text>
              </Pressable>
            </View> : null}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, padding: 20, paddingBottom: 40 },
  header: { gap: 12, marginBottom: 12 },
  titleRow: { alignItems: "center", flexDirection: "row", justifyContent: "flex-end", gap: 12 },
  search: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 10, borderWidth: 1, color: "#1e3325", fontSize: 16, minHeight: 48, paddingHorizontal: 14 },
  filters: { gap: 8, paddingVertical: 2 },
  filter: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, justifyContent: "center", minHeight: 40, paddingHorizontal: 13 },
  activeFilter: { backgroundColor: "#35644f", borderColor: "#35644f" },
  filterText: { color: "#35644f", fontSize: 14, fontWeight: "600" },
  activeFilterText: { color: "#ffffff" },
  count: { color: "#526354", fontSize: 14 },
  addOptions: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, overflow: "hidden" },
  option: { borderBottomColor: "#e1e7df", borderBottomWidth: 1, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10 },
  optionTitle: { color: "#244c38", fontSize: 16, fontWeight: "600" },
  optionHint: { color: "#526354", fontSize: 13, marginTop: 2 },
  actionText: { color: "#35644f", fontSize: 16, fontWeight: "600" },
  addAction: { backgroundColor: "#35644f", borderRadius: 10, minHeight: 44, justifyContent: "center", paddingHorizontal: 14 },
  addActionText: { color: "#ffffff", fontSize: 16, fontWeight: "600" },
  notice: { color: "#244c38", fontSize: 15, lineHeight: 21 },
  error: { color: "#a12f2f", fontSize: 15, lineHeight: 21 },
  empty: { color: "#465a4d", fontSize: 17, paddingVertical: 20 },
  item: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 8 },
  itemSummary: { alignItems: "center", flexDirection: "row", minHeight: 50 },
  itemMain: { flex: 1 },
  itemName: { color: "#244c38", fontSize: 17, fontWeight: "600" },
  itemDetail: { color: "#465a4d", fontSize: 14, marginTop: 2 },
  chevron: { color: "#526354", fontSize: 22, paddingHorizontal: 8 },
  expiry: { color: "#526354", fontSize: 13, marginBottom: 6 },
  expirySoon: { color: "#a12f2f", fontWeight: "600" },
  itemActions: { borderTopColor: "#e1e7df", borderTopWidth: 1, flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8, paddingTop: 6 },
  expandedDetail: { color: "#465a4d", fontSize: 14, width: "100%" },
  itemAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 2 },
  deleteText: { color: "#a12f2f", fontSize: 16, fontWeight: "600" },
});
