import { isManualGroceryItem, MAX_GROCERY_ITEMS, type GroceryItem } from "@pantry/shared/grocery";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth, type Session } from "@/auth/session";
import GroceryBuildView from "@/components/grocery/GroceryBuildView";
import GroceryItemForm, { type ItemFields } from "@/components/grocery/GroceryItemForm";
import GroceryListHeader from "@/components/grocery/GroceryListHeader";
import GroceryNameDialog from "@/components/grocery/GroceryNameDialog";
import GroceryPlanSection from "@/components/grocery/GroceryPlanSection";
import GroceryRecipeSection from "@/components/grocery/GroceryRecipeSection";
import GroceryShopView, { type BuildSection } from "@/components/grocery/GroceryShopView";
import { styles } from "@/components/grocery/styles";
import GroceryTransferSheet from "@/components/grocery/GroceryTransferSheet";
import { useGroceryList, type SourceChange } from "@/hooks/grocery/useGroceryList";
import { useGroceryTransfer } from "@/hooks/grocery/useGroceryTransfer";
import { useGroceryUndo } from "@/hooks/grocery/useGroceryUndo";
import { formatDayLabel, isWeekStart } from "@/meal-planner/plan";

const sectionCopy: Record<BuildSection, { title: string; hint: string }> = {
  plan: { title: "Add meal plan", hint: "Review the selected week, then add its meals to this grocery list." },
  recipes: { title: "Add recipes", hint: "Choose recipes and adjust how many full recipe batches to add." },
  manual: { title: "Add manual item", hint: "Add an item with your own quantity and unit." },
};

export default function GroceryListScreen({ session, initialWeekStart, initialRecipeId, initialListId }: {
  session: Session; initialWeekStart?: string; initialRecipeId?: string; initialListId?: string;
}) {
  const { clearSession } = useAuth();
  const { token } = session;
  const groceries = useGroceryList({ token, initialListId, onUnauthorized: clearSession });
  const transfer = useGroceryTransfer(groceries, { token, onUnauthorized: clearSession });
  const undo = useGroceryUndo(groceries, token);
  const { list, busy, conflict, error, setError } = groceries;
  const handoffWeek = initialWeekStart && isWeekStart(initialWeekStart) ? initialWeekStart : undefined;
  const firstView = initialRecipeId || handoffWeek ? "build" : "shop";
  const [view, setView] = useState<"shop" | "build">(firstView);
  const [section, setSection] = useState<BuildSection | null>(initialRecipeId ? "recipes" : handoffWeek ? "plan" : null);
  const [justImportedWeek, setJustImportedWeek] = useState(false);
  const [nameDialog, setNameDialog] = useState<"create" | "rename" | null>(null);
  /** The item being edited, or "new" while adding one. */
  const [sheetItem, setSheetItem] = useState<GroceryItem | "new" | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const disabled = busy || conflict;
  const handoffWeekLabel = handoffWeek ? formatDayLabel(handoffWeek, 0).replace(/^\w+, /, "") : null;

  function showView(next: "shop" | "build") {
    setView(next);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (next === "build" && view !== "build") groceries.refreshPreview();
  }

  function showNewList() {
    setView(firstView);
    setJustImportedWeek(false);
    if (handoffWeek) setSection("plan");
  }

  async function openList(id: string) {
    const opened = await groceries.openList(id);
    if (opened) showNewList();
    return opened;
  }

  async function submitName(name: string, showError: (message: string) => void) {
    if (nameDialog === "rename") return groceries.renameList(name, showError);
    const created = await groceries.createList(name, showError);
    if (created) showNewList();
    return created;
  }

  async function changeSources(change: SourceChange) {
    const saved = await groceries.changeSources(change);
    if (saved) setJustImportedWeek(false);
    return saved;
  }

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

  async function saveItem({ name, quantity, unit }: ItemFields) {
    if (!list) return;
    if (!name) { setError("Enter an item name."); return; }
    let items: GroceryItem[];
    if (sheetItem === null || sheetItem === "new") {
      if (list.items.length >= MAX_GROCERY_ITEMS) { setError("A grocery list can hold at most 1,000 items."); return; }
      items = [...list.items, {
        lineKey: `custom:${Date.now()}:${Math.random().toString(36).slice(2)}`,
        name, baseQuantity: quantity, baseUnit: unit,
        quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null,
      }];
    } else {
      items = list.items.map((item) => item.lineKey !== sheetItem.lineKey ? item : isManualGroceryItem(item)
        ? { ...item, name, baseQuantity: quantity, baseUnit: unit, quantityOverride: null, unitOverride: null }
        : { ...item, quantityOverride: quantity === item.baseQuantity ? null : quantity, unitOverride: unit === item.baseUnit ? null : unit });
    }
    if (await groceries.saveItems(items)) {
      setSheetItem(null);
      setSection(null);
    }
  }

  function openSheet(item: GroceryItem | "new") {
    if (disabled) return;
    setError(null);
    setSheetItem(item);
  }

  function openSection(next: BuildSection) {
    setError(null);
    setSection(next);
  }

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <GroceryListHeader
          disabled={disabled}
          emptyHint={handoffWeekLabel ? `Create a list to add your saved meal plan for the week of ${handoffWeekLabel}.` : undefined}
          list={list}
          lists={groceries.lists}
          loading={groceries.loadingLists || groceries.loadingDetail}
          onCreate={() => setNameDialog("create")}
          onOpen={openList}
          onRename={() => setNameDialog("rename")}
        />
        {groceries.loadingLists || groceries.loadingDetail ? <ActivityIndicator accessibilityLabel="Loading grocery list" color="#35644f" /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {list && handoffWeekLabel && !justImportedWeek ? <View style={styles.handoffCard}>
          <Text style={styles.handoffTitle}>Your meal plan is ready</Text>
          <Text style={styles.muted}>Review the meals for the week of {handoffWeekLabel}, then add them to {list.name}.</Text>
          <Pressable accessibilityRole="button" disabled={disabled} onPress={() => openSection("plan")} style={styles.handoffAction}>
            <Text style={styles.actionText}>Review planned meals</Text>
          </Pressable>
        </View> : null}
        {list ? <View style={styles.segmented}>
          {(["shop", "build"] as const).map((tab) => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: view === tab }}
            onPress={() => showView(tab)} style={[styles.segment, view === tab && styles.selectedSegment]}>
            <Text style={view === tab ? styles.selectedSegmentText : styles.segmentText}>{tab === "shop" ? "Shop" : "Build list"}</Text>
          </Pressable>)}
        </View> : null}
        {list && view === "build" ? <GroceryBuildView
          groceries={groceries}
          justImportedWeek={justImportedWeek}
          key={list.id}
          onAddRecipe={(recipeId) => void addRecipe(recipeId)}
          onOpenSection={openSection}
          onRemove={undo.removeItem}
          onShop={() => showView("shop")}
          token={token}
        /> : null}
        {list && view === "shop" ? <GroceryShopView
          disabled={disabled}
          isOffline={groceries.isOfflineWithTicks}
          list={list}
          onAddItem={() => openSheet("new")}
          onBuild={openSection}
          onEdit={openSheet}
          onRemove={undo.removeItem}
          onStartNewTrip={transfer.startNewTrip}
          onToggle={groceries.toggleItem}
          onTransfer={() => void transfer.openReview()}
          preview={groceries.preview}
          previewFailed={groceries.previewError !== null}
          togglesDisabled={conflict}
        /> : null}
      </ScrollView>
      {undo.removedNames ? <View style={styles.undoBar}>
        <Text accessibilityRole="alert" style={styles.undoMessage} numberOfLines={2}>
          {undo.removedNames.length === 1 ? `${undo.removedNames[0]} removed` : `${undo.removedNames.length} items removed`}
        </Text>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={() => void undo.undo()} style={styles.undoAction}
          accessibilityLabel={`Undo removal of ${undo.removedNames.length === 1 ? undo.removedNames[0] : `${undo.removedNames.length} items`}`}>
          {undo.isRestoring ? <ActivityIndicator color="#35644f" /> : <Text style={styles.undoActionText}>Undo</Text>}
        </Pressable>
      </View> : null}
      {list && view === "shop" ? <View style={styles.bottomBar}>
        <Pressable accessibilityRole="button" disabled={disabled} onPress={() => openSheet("new")} style={[styles.bottomAction, disabled && styles.disabled]}>
          <Text style={styles.actionText}>+ Add item</Text>
        </Pressable>
      </View> : null}

      <Modal visible={section !== null && list !== null} animationType="slide" presentationStyle="fullScreen"
        onRequestClose={() => { if (!busy) setSection(null); }}>
        <SafeAreaView style={styles.buildPage}>
          {section && list ? <ScrollView contentContainerStyle={styles.buildPageContent} keyboardShouldPersistTaps="handled">
            <Pressable accessibilityRole="button" accessibilityLabel="Close build list page" disabled={busy}
              onPress={() => setSection(null)} style={styles.pageBack}>
              <Text style={styles.pageBackText}>Done</Text>
            </Pressable>
            <Text style={styles.pageTitle}>{sectionCopy[section].title}</Text>
            <Text style={styles.pageHint}>{sectionCopy[section].hint}</Text>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {section === "plan" ? <GroceryPlanSection
              disabled={disabled}
              initialWeek={handoffWeek}
              isSaving={groceries.pendingSourceKey === "plan"}
              list={list}
              onChange={changeSources}
              onImported={() => { setJustImportedWeek(true); setSection(null); setView("build"); }}
              onUnauthorized={clearSession}
              token={token}
            /> : section === "recipes" ? <GroceryRecipeSection
              disabled={disabled}
              initialRecipeId={initialRecipeId}
              list={list}
              onAdd={addRecipe}
              onRemove={removeRecipe}
              onUnauthorized={clearSession}
              pendingSourceKey={groceries.pendingSourceKey}
              token={token}
            /> : <GroceryItemForm busy={busy} disabled={disabled} labelled onSubmit={(fields) => void saveItem(fields)} />}
          </ScrollView> : null}
        </SafeAreaView>
      </Modal>
      <GroceryNameDialog
        busy={busy}
        currentName={nameDialog === "rename" ? list?.name : undefined}
        onClose={() => setNameDialog(null)}
        onSubmit={submitName}
        visible={nameDialog !== null}
      />
      <Modal visible={sheetItem !== null} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { if (!busy) setSheetItem(null); }}>
        <SafeAreaView style={styles.modalScreen}>
          {sheetItem ? <>
            <View style={styles.modalHeader}>
              <Text style={styles.heading}>{sheetItem === "new" ? "Add item" : "Edit item"}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => setSheetItem(null)} style={styles.textButton}>
                <Text style={styles.secondaryText}>Cancel</Text>
              </Pressable>
            </View>
            <GroceryItemForm busy={busy} disabled={disabled} item={sheetItem === "new" ? undefined : sheetItem} onSubmit={(fields) => void saveItem(fields)} />
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </> : null}
        </SafeAreaView>
      </Modal>
      <GroceryTransferSheet busy={busy} transfer={transfer} />
    </SafeAreaView>
  );
}
