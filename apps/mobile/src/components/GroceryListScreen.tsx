import { groceryAmountOverride, isManualGroceryItem, MAX_GROCERY_ITEMS, MAX_GROCERY_RECIPES, type GroceryItem } from "@pantry/shared/grocery";
import { receiptText } from "@pantry/shared/receipt";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useAuth, type Session } from "@/auth/session";
import { showActionMenu, type MenuOption } from "@/components/actionMenu";
import { useTabBarSpace, useTabBarTop } from "@/components/FloatingTabBar";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import GroceryItemForm, { type ItemFields } from "@/components/grocery/GroceryItemForm";
import GroceryListPicker from "@/components/grocery/GroceryListPicker";
import GroceryNameDialog from "@/components/grocery/GroceryNameDialog";
import GroceryPlanSection from "@/components/grocery/GroceryPlanSection";
import GroceryQuickAdd from "@/components/grocery/GroceryQuickAdd";
import GroceryRecipeIdeas from "@/components/grocery/GroceryRecipeIdeas";
import GroceryRecipeSection from "@/components/grocery/GroceryRecipeSection";
import GroceryShopView, { type AddSource } from "@/components/grocery/GroceryShopView";
import { styles as groceryStyles } from "@/components/grocery/styles";
import GroceryTransferSheet from "@/components/grocery/GroceryTransferSheet";
import ReceiptScanSheet from "@/components/ReceiptScanSheet";
import { Banner } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { shareChecklist } from "@/grocery/export";
import { useGroceryList, type SourceChange } from "@/hooks/grocery/useGroceryList";
import { useGroceryTransfer } from "@/hooks/grocery/useGroceryTransfer";
import { useGroceryUndo } from "@/hooks/grocery/useGroceryUndo";
import { formatDayLabel, isWeekStart } from "@/meal-planner/plan";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

type PageSource = Exclude<AddSource, "manual">;
const pageCopy: Record<PageSource, { title: string; hint: string }> = {
  plan: { title: "From your plan", hint: "Pick a week, then add its meals to this list." },
  recipes: { title: "From recipes", hint: "Choose recipes and how many batches of each to buy for." },
  ideas: { title: "Recipe ideas", hint: "Recipes that mostly use what is in your pantry or already on this list." },
};

const newItem = ({ name, quantity, unit }: ItemFields): GroceryItem => ({
  lineKey: `custom:${Date.now()}:${Math.random().toString(36).slice(2)}`,
  name, baseQuantity: quantity, baseUnit: unit,
  quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null,
});

export default function GroceryListScreen({ session, initialWeekStart, initialRecipeId, initialListId }: {
  session: Session; initialWeekStart?: string; initialRecipeId?: string; initialListId?: string;
}) {
  const { clearSession } = useAuth();
  const tabBarSpace = useTabBarSpace();
  const tabBarTop = useTabBarTop();
  const { token } = session;
  const groceries = useGroceryList({ token, initialListId, onUnauthorized: clearSession });
  const transfer = useGroceryTransfer(groceries, { userId: session.user.id, token, onUnauthorized: clearSession });
  const undo = useGroceryUndo(groceries, token);
  const { list, lists, busy, conflict, error, setError } = groceries;
  const handoffWeek = initialWeekStart && isWeekStart(initialWeekStart) ? initialWeekStart : undefined;
  const [page, setPage] = useState<PageSource | null>(initialRecipeId ? "recipes" : null);
  const [showHandoff, setShowHandoff] = useState(Boolean(handoffWeek));
  const [notice, setNotice] = useState<string | null>(null);
  const [nameDialog, setNameDialog] = useState<"create" | "rename" | null>(null);
  /** The item being edited, or "new" while adding one. */
  const [sheetItem, setSheetItem] = useState<GroceryItem | "new" | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const disabled = busy || conflict;
  const loading = groceries.loadingLists || groceries.loadingDetail;
  const handoffWeekLabel = handoffWeek ? formatDayLabel(handoffWeek, 0).replace(/^\w+, /, "") : null;
  const items = list?.items.filter((item) => !item.dismissed) ?? [];
  const inCart = items.filter((item) => item.checked);
  const transferable = inCart.filter((item) => !item.transferred && item.purchaseInstanceId);

  async function openList(id: string) {
    setNotice(null);
    return groceries.openList(id);
  }

  async function submitName(name: string, showError: (message: string) => void) {
    if (nameDialog === "rename") return groceries.renameList(name, showError);
    setNotice(null);
    return groceries.createList(name, showError);
  }

  const changeSources = (change: SourceChange) => groceries.changeSources(change);

  const addRecipe = (recipeId: string) => changeSources({
    key: `recipe:${recipeId}`,
    label: "add this recipe",
    apply: (current) => ({ ...current, recipes: [...current.recipes, { recipeId, source: "MANUAL", plannedServings: null }] }),
  });

  const removeRecipe = (recipeId: string) => changeSources({
    key: `recipe:${recipeId}`,
    label: "remove this recipe",
    apply: (current) => {
      const index = current.recipes.findIndex((recipe) => recipe.recipeId === recipeId && recipe.source === "MANUAL");
      return { ...current, recipes: current.recipes.filter((_, position) => position !== index) };
    },
  });

  async function addItems(added: ItemFields[]) {
    if (!list) return false;
    if (list.items.length + added.length > MAX_GROCERY_ITEMS) { setError("A grocery list can hold at most 1,000 items."); return false; }
    return groceries.saveItems([...list.items, ...added.map(newItem)]);
  }

  async function saveItem({ name, quantity, unit }: ItemFields) {
    if (!list || sheetItem === null) return;
    if (!name) { setError("Enter an item name."); return; }
    const saved = sheetItem === "new" ? await addItems([{ name, quantity, unit }])
      : await groceries.saveItems(list.items.map((item) => item.lineKey !== sheetItem.lineKey ? item : isManualGroceryItem(item)
        ? { ...item, name, baseQuantity: quantity, baseUnit: unit, quantityOverride: null, unitOverride: null }
        : { ...item, ...groceryAmountOverride(item, quantity, unit) }));
    if (saved) setSheetItem(null);
  }

  function openSheet(item: GroceryItem | "new") {
    if (disabled) return;
    setError(null);
    setSheetItem(item);
  }

  function openAdd(source: AddSource) {
    if (disabled) return;
    setError(null);
    setNotice(null);
    if (source === "manual") { openSheet("new"); return; }
    if (source === "ideas") groceries.refreshPreview();
    setPage(source);
  }

  /** Opens the receipt scan, once the latest ticks are saved so its matches are right. */
  async function scanReceipt() {
    setError(null);
    setNotice(null);
    if (await groceries.runChange(async () => await groceries.settleChecks() !== null, () => undefined)) setIsScanning(true);
  }

  function showAddMenu() {
    showActionMenu({ tone: "groceries", title: "Add to list", subtitle: list?.name, options: [
      { label: "Item with an amount", icon: { ios: "square.and.pencil", android: "edit_note", web: "edit_note" }, onPress: () => openAdd("manual") },
      { label: "From this week's plan", icon: { ios: "calendar", android: "event", web: "event" }, onPress: () => openAdd("plan") },
      { label: "From recipes", icon: { ios: "book", android: "menu_book", web: "menu_book" }, onPress: () => openAdd("recipes") },
      ...(list && list.recipes.length < MAX_GROCERY_RECIPES ? [{ label: "Recipe ideas", icon: { ios: "lightbulb", android: "lightbulb", web: "lightbulb" } as const, onPress: () => openAdd("ideas") }] : []),
    ] });
  }

  function confirmDelete(name: string) {
    Alert.alert("Delete list?", `Delete ${name} and everything on it? This can’t be undone.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => { setNotice(null); void groceries.deleteList(); } },
    ]);
  }

  function showMoreMenu() {
    if (!list) return;
    const options: MenuOption[] = [];
    if (transferable.length) options.push({ label: "Add to pantry", icon: { ios: "basket", android: "shopping_basket", web: "shopping_basket" }, onPress: () => void transfer.openReview() });
    options.push({ label: receiptText.title, icon: { ios: "doc.text.viewfinder", android: "document_scanner", web: "document_scanner" }, onPress: () => void scanReceipt() });
    if (inCart.length) options.push({ label: "Start new trip", icon: { ios: "arrow.counterclockwise", android: "refresh", web: "refresh" }, onPress: transfer.startNewTrip });
    if (items.length > inCart.length) options.push({ label: "Share list", icon: { ios: "square.and.arrow.up", android: "share", web: "share" }, onPress: () => void shareChecklist(list) });
    options.push({ label: "Rename list", icon: { ios: "pencil", android: "edit", web: "edit" }, onPress: () => setNameDialog("rename") });
    if (list.items.length || list.recipes.length) options.push({ label: "Clear list", icon: { ios: "xmark.circle", android: "clear_all", web: "clear_all" }, destructive: true, onPress: () => { setNotice(null); void undo.clearList(); } });
    options.push({ label: "Delete list", icon: { ios: "trash", android: "delete", web: "delete" }, destructive: true, onPress: () => confirmDelete(list.name) });
    showActionMenu({ tone: "groceries", title: list.name, options });
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader tone="groceries" foods={["greens", "bread"]} title="Groceries" actions={list ? <>
        <HeaderButton icon={{ ios: "ellipsis", android: "more_horiz", web: "more_horiz" }} label="More list actions" disabled={disabled} onPress={showMoreMenu} />
        <HeaderButton icon={{ ios: "plus", android: "add", web: "add" }} label="Add to list" primary disabled={disabled} onPress={showAddMenu} />
      </> : undefined}>
        {list ? <GroceryListPicker lists={lists} currentId={list.id} currentName={list.name} disabled={disabled || loading}
          onOpen={(id) => void openList(id)} onCreate={() => setNameDialog("create")} /> : null}
      </ScreenHeader>
      {list ? <View style={styles.quickAdd}>
        <GroceryQuickAdd key={list.id} busy={disabled || loading || sheetItem !== null}
          onAdd={(names) => addItems(names.map((name) => ({ name, quantity: "", unit: "" })))} />
      </View> : null}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]} keyboardShouldPersistTaps="handled">
        {loading ? <ActivityIndicator accessibilityLabel="Loading grocery list" color={colors.primary} /> : null}
        {error && sheetItem === null && page === null ? <Banner>{error}</Banner> : null}
        {list && showHandoff && handoffWeekLabel ? <View style={styles.handoff}>
          <Text style={styles.handoffTitle}>Shop for your plan</Text>
          <Text style={styles.muted}>Add the meals planned for the week of {handoffWeekLabel} to {list.name}.</Text>
          <View style={styles.handoffActions}>
            <Pressable accessibilityRole="button" disabled={disabled} onPress={() => openAdd("plan")} style={styles.handoffPrimary}>
              <Text style={styles.handoffPrimaryText}>Review meals</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setShowHandoff(false)} style={styles.handoffLater}>
              <Text style={styles.handoffLaterText}>Not now</Text>
            </Pressable>
          </View>
        </View> : null}
        {!list && !loading ? <View style={styles.listsCard}>
          <Text style={styles.handoffTitle}>{lists.length ? "Choose a list" : "Make your first list"}</Text>
          <Text style={styles.muted}>{handoffWeekLabel ? `Create or open a list to add your plan for the week of ${handoffWeekLabel}.` : "Keep one list for the week, or one per trip."}</Text>
          {lists.map((entry) => <Pressable key={entry.id} accessibilityRole="button" disabled={disabled} onPress={() => void openList(entry.id)}
            style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
            <Text style={styles.listName}>{entry.name}</Text>
            <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.textMuted} size={12} weight="semibold" />
          </Pressable>)}
          <Pressable accessibilityRole="button" disabled={disabled} onPress={() => setNameDialog("create")} style={styles.handoffPrimary}>
            <Text style={styles.handoffPrimaryText}>New list</Text>
          </Pressable>
        </View> : null}
        {list ? <GroceryShopView
          disabled={disabled}
          isOffline={groceries.isOfflineWithTicks}
          list={list}
          notice={notice}
          onAdd={openAdd}
          onEdit={openSheet}
          onRemove={undo.removeItem}
          onScanReceipt={() => void scanReceipt()}
          onStartNewTrip={transfer.startNewTrip}
          onToggle={groceries.toggleItem}
          onTransfer={() => void transfer.openReview()}
          preview={groceries.preview}
          previewFailed={groceries.previewError !== null}
          togglesDisabled={conflict}
        /> : null}
      </ScrollView>
      {undo.message ? <View style={[groceryStyles.undoBar, { bottom: tabBarTop }]}>
        <Text accessibilityRole="alert" style={groceryStyles.undoMessage} numberOfLines={2}>
          {undo.message}
        </Text>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={() => void undo.undo()} style={groceryStyles.undoAction}
          accessibilityLabel={undo.undoLabel}>
          {undo.isRestoring ? <ActivityIndicator color={colors.primary} /> : <Text style={groceryStyles.undoActionText}>Undo</Text>}
        </Pressable>
      </View> : null}

      <Modal visible={page !== null && list !== null} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { if (!busy) setPage(null); }}>
        <View style={styles.sheet}>
          {page && list ? <>
            <SheetHeader tone="groceries" title={pageCopy[page].title} right={{ label: "Done", accessibilityLabel: "Done adding", disabled: busy, onPress: () => setPage(null) }} />
            <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.muted}>{pageCopy[page].hint}</Text>
              {error ? <Banner>{error}</Banner> : null}
              {page === "plan" ? <GroceryPlanSection
                disabled={disabled}
                initialWeek={handoffWeek}
                isSaving={groceries.pendingSourceKey === "plan"}
                list={list}
                onChange={changeSources}
                onImported={() => {
                  setShowHandoff(false);
                  setPage(null);
                  setNotice("Meal plan added. Your list is saved and ready to shop.");
                }}
                onUnauthorized={clearSession}
                token={token}
              /> : page === "recipes" ? <GroceryRecipeSection
                disabled={disabled}
                initialRecipeId={initialRecipeId}
                list={list}
                onAdd={addRecipe}
                onRemove={removeRecipe}
                onUnauthorized={clearSession}
                pendingSourceKey={groceries.pendingSourceKey}
                token={token}
              /> : <GroceryRecipeIdeas
                alwaysOpen
                disabled={disabled || list.recipes.length >= MAX_GROCERY_RECIPES}
                error={groceries.previewError}
                loading={groceries.previewLoading}
                onAdd={(recipeId) => void addRecipe(recipeId)}
                pendingSourceKey={groceries.pendingSourceKey}
                recommendations={groceries.preview?.recommendations ?? []}
                token={token}
              />}
            </ScrollView>
          </> : null}
        </View>
      </Modal>
      <Modal visible={sheetItem !== null} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { if (!busy) setSheetItem(null); }}>
        <View style={styles.sheet}>
          {sheetItem ? <GroceryItemForm busy={busy} disabled={disabled} error={error} item={sheetItem === "new" ? undefined : sheetItem}
            onClose={() => setSheetItem(null)} onSubmit={(fields) => void saveItem(fields)} /> : null}
        </View>
      </Modal>
      <GroceryNameDialog
        busy={busy}
        currentName={nameDialog === "rename" ? list?.name : undefined}
        onClose={() => setNameDialog(null)}
        onSubmit={submitName}
        visible={nameDialog !== null}
      />
      {isScanning && list ? <ReceiptScanSheet userId={session.user.id} token={token} groceryListId={list.id} onUnauthorized={clearSession}
        onClose={() => setIsScanning(false)} onSaved={() => void groceries.reloadList()} /> : null}
      <GroceryTransferSheet busy={busy} transfer={transfer} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 14 },
  quickAdd: { paddingHorizontal: 20, paddingTop: 14 },
  pressed: { opacity: 0.6 },
  muted: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  handoff: { backgroundColor: colors.warningSoft, borderRadius: 24, gap: 8, padding: 16 },
  handoffTitle: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700" },
  handoffActions: { alignItems: "center", flexDirection: "row", gap: 8, marginTop: 4 },
  handoffPrimary: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 22, justifyContent: "center", minHeight: 44, paddingHorizontal: 18 },
  handoffPrimaryText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  handoffLater: { justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  handoffLaterText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  listsCard: { backgroundColor: colors.surface, borderRadius: 24, gap: 8, padding: 16 },
  listRow: { alignItems: "center", borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: 48 },
  listName: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  sheet: { backgroundColor: colors.background, flex: 1 },
  sheetContent: { gap: 12, padding: 16, paddingBottom: 40 },
});
