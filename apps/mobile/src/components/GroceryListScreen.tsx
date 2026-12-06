import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, patchJson, postJson, putJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import {
  isGroceryListResponse, isGroceryListsResponse, isGroceryPreviewResponse, type GroceryItem,
  type GroceryList, type GroceryListSummary, type GroceryPreviewLine, type GroceryRecipe,
  type GroceryRecommendation,
} from "@/grocery/list";
import { currentWeekStart, formatDayLabel, isWeeklyPlanResponse, shiftCalendarDate } from "@/meal-planner/plan";
import { isPantryResponse, type PantryItem } from "@/pantry/item";
import { filterRecipes, isRecipeList, type RecipeSummary } from "@/recipes/recipe";

const listPath = (id: string): `/${string}` => `/api/grocery-lists/${encodeURIComponent(id)}`;
const previewPath = (id: string): `/${string}` => `/api/grocery-lists/${encodeURIComponent(id)}/preview`;
const shownQuantity = (item: GroceryItem) => item.quantityOverride ?? item.baseQuantity;
const shownUnit = (item: GroceryItem) => item.unitOverride ?? item.baseUnit;
const newManualLineKey = () => `custom:${Date.now()}:${Math.random().toString(36).slice(2)}`;
const selectedPantryIds = (list: GroceryList) => [...new Set(list.items.flatMap((item) => item.pantryItemId ? [item.pantryItemId] : []))];
const isMonday = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getUTCDay() === 1;
};

type SourceChange = {
  listId: string;
  revision: number;
  recipes: GroceryRecipe[];
  selectedPantryItemIds: string[];
  importedWeeklyPlanId: string | null;
  label: string;
};

export default function GroceryListScreen({ session, initialWeekStart }: { session: Session; initialWeekStart?: string }) {
  const { clearSession } = useAuth();
  const [lists, setLists] = useState<GroceryListSummary[]>([]);
  const [list, setList] = useState<GroceryList | null>(null);
  const [loadingLists, setLoadingLists] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [view, setView] = useState<"shop" | "build">(initialWeekStart && isMonday(initialWeekStart) ? "build" : "shop");
  const [buildSection, setBuildSection] = useState<"plan" | "recipes" | "pantry" | "ideas">("plan");
  const [showLists, setShowLists] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);
  const [showListActions, setShowListActions] = useState(false);
  const [showRename, setShowRename] = useState(false);
  const [renameName, setRenameName] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemQuantity, setNewItemQuantity] = useState("");
  const [newItemUnit, setNewItemUnit] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [sourceAttempt, setSourceAttempt] = useState(0);
  const [recipeQuery, setRecipeQuery] = useState("");
  const [pantryQuery, setPantryQuery] = useState("");
  const [weekStart, setWeekStart] = useState(initialWeekStart && isMonday(initialWeekStart) ? initialWeekStart : currentWeekStart);
  const [planLoading, setPlanLoading] = useState(false);
  const [previewLines, setPreviewLines] = useState<GroceryPreviewLine[]>([]);
  const [recommendations, setRecommendations] = useState<GroceryRecommendation[]>([]);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pendingSources, setPendingSources] = useState<SourceChange | null>(null);
  const previewRequest = useRef(0);

  function clearItemDrafts() {
    setEditingKey(null);
    setEditName("");
    setEditQuantity("");
    setEditUnit("");
    setNewItemName("");
    setNewItemQuantity("");
    setNewItemUnit("");
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      getJson("/api/recipes", isRecipeList, session.token),
      getJson("/api/pantry-items", isPantryResponse, session.token),
    ]).then(
      ([recipeResult, pantryResult]) => {
        if (!active) return;
        setRecipes(recipeResult.recipes);
        setPantryItems(pantryResult.items);
        setSourcesError(null);
        setSourcesLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setSourcesError(caught instanceof Error ? caught.message : "Unable to load recipes and pantry items.");
        setSourcesLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, session.token, sourceAttempt]);

  function refreshSources() {
    if (busyRef.current) return;
    setSourcesLoading(true);
    setSourceAttempt((current) => current + 1);
  }

  const refreshPreview = useCallback(async (current: GroceryList) => {
    const request = ++previewRequest.current;
    try {
      const result = await postJson(previewPath(current.id), {
        recipes: current.recipes,
        selectedPantryItemIds: selectedPantryIds(current),
        importedWeeklyPlanId: current.importedWeeklyPlanId,
      }, isGroceryPreviewResponse, session.token);
      if (request !== previewRequest.current) return;
      setPreviewLines(result.lines);
      setRecommendations(result.recommendations);
      setPreviewError(null);
    } catch (caught) {
      if (request !== previewRequest.current) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setPreviewError(caught instanceof Error ? caught.message : "Unable to load calculated suggestions.");
    }
  }, [clearSession, session.token]);

  function confirmDiscard(action: () => void) {
    const hasDraft = Boolean(
      newItemName.trim() || newItemQuantity.trim() || newItemUnit.trim() || editingKey ||
      (list && renameName.trim() !== list.name) || pendingSources
    );
    if (!hasDraft) { action(); return; }
    Alert.alert("Discard entered changes?", "Opening, creating, or reloading a list discards pending source changes and entered item or name fields.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: action },
    ]);
  }

  useEffect(() => {
    let active = true;
    getJson("/api/grocery-lists", isGroceryListsResponse, session.token).then(
      (result) => {
        if (!active) return;
        setLists(result.lists);
        setError(null);
        setLoadingLists(false);
        if (!result.lists[0]) return;
        setLoadingDetail(true);
        getJson(listPath(result.lists[0].id), isGroceryListResponse, session.token).then(
          (detail) => {
            if (!active) return;
            setList(detail.list);
            setRenameName(detail.list.name);
            void refreshPreview(detail.list);
          },
          (caught: unknown) => {
            if (!active) return;
            if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
            setError(caught instanceof Error ? caught.message : "Unable to load your grocery list.");
          },
        ).finally(() => { if (active) setLoadingDetail(false); });
      },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
        setError(caught instanceof Error ? caught.message : "Unable to load grocery lists.");
        setLoadingLists(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, refreshPreview, session.token]);

  function handleError(caught: unknown, fallback: string) {
    if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
    if (caught instanceof ApiError && caught.status === 404) {
      setList(null);
      setError("That list no longer exists. Refresh your lists.");
      return;
    }
    if (caught instanceof ApiError && caught.status === 409) {
      setConflict(true);
      setError("This list changed on another device. Reload it, then repeat your change.");
      return;
    }
    setError(caught instanceof Error ? caught.message : fallback);
  }

  async function refreshLists() {
    if (busyRef.current) return;
    setLoadingLists(true);
    try {
      const result = await getJson("/api/grocery-lists", isGroceryListsResponse, session.token);
      setLists(result.lists);
      setError(null);
    } catch (caught) {
      handleError(caught, "Unable to refresh grocery lists.");
    } finally { setLoadingLists(false); }
  }

  async function openList(id: string) {
    if (busyRef.current || loadingDetail || planLoading) return;
    previewRequest.current += 1;
    setLoadingDetail(true);
    setList(null);
    setConflict(false);
    setPendingSources(null);
    setPreviewLines([]);
    setRecommendations([]);
    setPreviewError(null);
    clearItemDrafts();
    setError(null);
    try {
      const result = await getJson(listPath(id), isGroceryListResponse, session.token);
      setList(result.list);
      setRenameName(result.list.name);
      setView(initialWeekStart && isMonday(initialWeekStart) ? "build" : "shop");
      setShowLists(false);
      setShowListActions(false);
      void refreshPreview(result.list);
    } catch (caught) {
      handleError(caught, "Unable to load this list.");
    } finally { setLoadingDetail(false); }
  }

  async function reloadList() {
    if (!list || busyRef.current) return;
    setLoadingDetail(true);
    try {
      const result = await getJson(listPath(list.id), isGroceryListResponse, session.token);
      setList(result.list);
      setRenameName(result.list.name);
      setConflict(false);
      setPendingSources(null);
      clearItemDrafts();
      setError(null);
      void refreshPreview(result.list);
    } catch (caught) {
      handleError(caught, "Unable to reload this list.");
    } finally { setLoadingDetail(false); }
  }

  async function createList() {
    const name = newListName.trim();
    if (!name || name.length > 100) { setError("Enter a list name up to 100 characters."); return; }
    if (busyRef.current || loadingLists || loadingDetail) return;
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const created = await postJson("/api/grocery-lists", { name }, isGroceryListResponse, session.token);
      setNewListName("");
      setList(created.list);
      setRenameName(created.list.name);
      setView(initialWeekStart && isMonday(initialWeekStart) ? "build" : "shop");
      setShowLists(false);
      setConflict(false);
      setPendingSources(null);
      clearItemDrafts();
      setLists((current) => [{ id: created.list.id, name: created.list.name, updatedAt: created.list.updatedAt, itemCount: 0 }, ...current]);
      void refreshPreview(created.list);
    } catch (caught) { handleError(caught, "Unable to create this list."); }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function renameList() {
    if (!list || busyRef.current) return;
    const name = renameName.trim();
    if (!name || name.length > 100) { setError("Enter a list name up to 100 characters."); return; }
    if (name === list.name) return;
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const result = await patchJson(listPath(list.id), { name, expectedRevision: list.revision }, isGroceryListResponse, session.token);
      setList(result.list);
      setShowRename(false);
      setShowListActions(false);
      setLists((current) => current.map((item) => item.id === result.list.id
        ? { ...item, name: result.list.name, updatedAt: result.list.updatedAt } : item));
    } catch (caught) { handleError(caught, "Unable to rename this list."); }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function saveItems(items: GroceryItem[], onSaved?: () => void) {
    if (!list || busyRef.current || conflict) return;
    const current = list;
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const result = await putJson(listPath(current.id), {
        expectedRevision: current.revision,
        importedWeeklyPlanId: current.importedWeeklyPlanId,
        recipes: current.recipes,
        items,
      }, isGroceryListResponse, session.token);
      setList(result.list);
      setLists((previous) => previous.map((item) => item.id === result.list.id
        ? { ...item, itemCount: result.list.items.length, updatedAt: result.list.updatedAt } : item));
      onSaved?.();
      void refreshPreview(result.list);
    } catch (caught) { handleError(caught, "Unable to save this list."); }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function applySources(change: SourceChange) {
    if (!list || list.id !== change.listId || list.revision !== change.revision) {
      setError("The grocery list changed. Review its latest sources, then choose again.");
      return;
    }
    if (busyRef.current || conflict) return;
    if (change.recipes.length > 200) { setError("A grocery list can include at most 200 recipe selections."); return; }
    const current = list;
    setPendingSources(change);
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const preview = await postJson(previewPath(current.id), {
        recipes: change.recipes,
        selectedPantryItemIds: change.selectedPantryItemIds,
        importedWeeklyPlanId: change.importedWeeklyPlanId,
      }, isGroceryPreviewResponse, session.token);
      if (preview.snapshot.items.length > 1000) {
        setError("This selection would create more than 1,000 grocery items."); return;
      }
      const result = await putJson(listPath(current.id), {
        ...preview.snapshot, expectedRevision: current.revision,
      }, isGroceryListResponse, session.token);
      setList(result.list);
      setLists((previous) => previous.map((item) => item.id === result.list.id
        ? { ...item, itemCount: result.list.items.length, updatedAt: result.list.updatedAt } : item));
      previewRequest.current += 1;
      setPreviewLines(preview.lines);
      setRecommendations(preview.recommendations);
      setPreviewError(null);
      setPendingSources(null);
      setConflict(false);
      setError(null);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) {
        setError("A selected recipe, pantry item, or meal plan is unavailable. Refresh recipes and pantry items, then try again.");
      } else {
        handleError(caught, `Unable to ${change.label}.`);
      }
    } finally { busyRef.current = false; setBusy(false); }
  }

  async function importWeek() {
    if (!list || busyRef.current || planLoading || !isMonday(weekStart)) return;
    const current = list;
    setPlanLoading(true); setError(null);
    try {
      const { plan } = await getJson(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse, session.token);
      if (!plan) { setError("No meal plan exists for this week."); return; }
      if (plan.meals.length === 0) { setError("This week's meal plan has no recipes yet."); return; }
      const change: SourceChange = {
        listId: current.id,
        revision: current.revision,
        recipes: [
          ...current.recipes.filter((recipe) => recipe.source === "MANUAL"),
          ...plan.meals.map((meal) => ({ recipeId: meal.recipeId, source: "WEEKLY_PLAN" as const })),
        ],
        selectedPantryItemIds: selectedPantryIds(current),
        importedWeeklyPlanId: plan.id,
        label: "import this meal plan",
      };
      const apply = () => { void applySources(change); };
      if (current.importedWeeklyPlanId) {
        Alert.alert("Replace imported week?", "This replaces the planned recipes in this grocery list. Recipes you added separately and manual items will stay.", [
          { text: "Cancel", style: "cancel" },
          { text: "Replace", onPress: apply },
        ]);
      } else {
        apply();
      }
    } catch (caught) { handleError(caught, "Unable to load this meal plan."); }
    finally { setPlanLoading(false); }
  }

  function removeImportedWeek() {
    if (!list || busyRef.current || !list.importedWeeklyPlanId) return;
    const current = list;
    Alert.alert("Remove imported plan?", "The planned recipes will leave this grocery list. Manual recipes and items will stay.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { void applySources({
        listId: current.id,
        revision: current.revision,
        recipes: current.recipes.filter((recipe) => recipe.source === "MANUAL"),
        selectedPantryItemIds: selectedPantryIds(current), importedWeeklyPlanId: null,
        label: "remove the imported plan",
      }); } },
    ]);
  }

  function addRecipe(recipeId: string) {
    if (!list || busyRef.current || list.recipes.some((recipe) => recipe.recipeId === recipeId && recipe.source === "MANUAL")) return;
    void applySources({
      listId: list.id,
      revision: list.revision,
      recipes: [...list.recipes, { recipeId, source: "MANUAL" }],
      selectedPantryItemIds: selectedPantryIds(list), importedWeeklyPlanId: list.importedWeeklyPlanId,
      label: "add this recipe",
    });
  }

  function removeRecipe(recipeId: string) {
    if (!list || busyRef.current) return;
    void applySources({
      listId: list.id,
      revision: list.revision,
      recipes: list.recipes.filter((recipe) => !(recipe.recipeId === recipeId && recipe.source === "MANUAL")),
      selectedPantryItemIds: selectedPantryIds(list), importedWeeklyPlanId: list.importedWeeklyPlanId,
      label: "remove this recipe",
    });
  }

  function togglePantryItem(id: string) {
    if (!list || busyRef.current) return;
    const selected = new Set(selectedPantryIds(list));
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    void applySources({
      listId: list.id,
      revision: list.revision,
      recipes: list.recipes, selectedPantryItemIds: [...selected],
      importedWeeklyPlanId: list.importedWeeklyPlanId, label: "update pantry sources",
    });
  }

  function addItem() {
    if (!list || busy || conflict) return;
    const name = newItemName.trim();
    const quantity = newItemQuantity.trim();
    const unit = newItemUnit.trim();
    if (!name || name.length > 200 || quantity.length > 100 || unit.length > 100) {
      setError("Enter an item name (up to 200 characters) and shorter quantity and unit values."); return;
    }
    if (list.items.length >= 1000) { setError("A grocery list can hold at most 1,000 items."); return; }
    const item: GroceryItem = {
      lineKey: newManualLineKey(),
      name, baseQuantity: quantity, baseUnit: unit,
      quantityOverride: null, unitOverride: null, checked: false, dismissed: false, pantryItemId: null,
    };
    void saveItems([...list.items, item], () => { setNewItemName(""); setNewItemQuantity(""); setNewItemUnit(""); setShowAddItem(false); });
  }

  function startEdit(item: GroceryItem) {
    if (busy || conflict) return;
    setEditingKey(item.lineKey);
    setEditName(item.name);
    setEditQuantity(shownQuantity(item));
    setEditUnit(shownUnit(item));
    setError(null);
  }

  function saveEdit() {
    if (!list || !editingKey || busy || conflict) return;
    const item = list.items.find((row) => row.lineKey === editingKey);
    if (!item) { setEditingKey(null); return; }
    const name = editName.trim();
    const quantity = editQuantity.trim();
    const unit = editUnit.trim();
    if (!name || name.length > 200 || quantity.length > 100 || unit.length > 100) {
      setError("Enter an item name (up to 200 characters) and shorter quantity and unit values."); return;
    }
    const manual = item.lineKey.startsWith("custom:");
    const changed: GroceryItem = manual ? {
      ...item, name, baseQuantity: quantity, baseUnit: unit, quantityOverride: null, unitOverride: null,
    } : {
      ...item,
      quantityOverride: quantity === item.baseQuantity ? null : quantity,
      unitOverride: unit === item.baseUnit ? null : unit,
    };
    void saveItems(list.items.map((row) => row.lineKey === editingKey ? changed : row), () => setEditingKey(null));
  }

  const activeItems = list?.items.filter((item) => !item.dismissed) ?? [];
  const uncheckedItems = activeItems.filter((item) => !item.checked);
  const checkedItems = activeItems.filter((item) => item.checked);
  const selectedPantry = list ? new Set(selectedPantryIds(list)) : new Set<string>();
  const manualRecipes = list?.recipes.filter((recipe) => recipe.source === "MANUAL") ?? [];
  const plannedRecipeCount = list?.recipes.filter((recipe) => recipe.source === "WEEKLY_PLAN").length ?? 0;
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const visibleRecipes = filterRecipes(recipes, recipeQuery).filter((recipe) =>
    !manualRecipes.some((selected) => selected.recipeId === recipe.id)).slice(0, 20);
  const visiblePantryItems = pantryItems.filter((item) => item.name.toLowerCase().includes(pantryQuery.trim().toLowerCase())).slice(0, 20);
  const previewById = new Map(previewLines.map((line) => [line.id, line]));

  function renderShopItem(item: GroceryItem) {
    if (!list) return null;
    return <View key={item.lineKey} style={styles.itemRow}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={item.name}
        accessibilityState={{ checked: item.checked, disabled: busy || conflict }} disabled={busy || conflict}
        onPress={() => void saveItems(list.items.map((row) => row.lineKey === item.lineKey ? { ...row, checked: !row.checked } : row))}
        style={styles.checkbox}><Text style={styles.checkText}>{item.checked ? "☑" : "□"}</Text></Pressable>
      <View style={styles.flex}>
        <Text style={[styles.itemName, item.checked && styles.checked]}>{item.name}</Text>
        <Text style={styles.muted}>{[shownQuantity(item), shownUnit(item)].filter(Boolean).join(" ") || "No quantity"}</Text>
        {previewById.get(item.lineKey)?.warning ? <Text style={styles.muted}>{previewById.get(item.lineKey)?.warning}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} disabled={busy || conflict} onPress={() => startEdit(item)} style={styles.smallAction}>
        <Text style={styles.secondaryText}>Edit</Text>
      </Pressable>
    </View>;
  }

  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.listHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose grocery list" accessibilityState={{ expanded: showLists }}
            onPress={() => { setShowLists((current) => !current); setShowListActions(false); }} style={styles.listPicker}>
            <Text style={styles.listPickerLabel}>CURRENT LIST</Text>
            <Text numberOfLines={1} style={styles.listPickerName}>{list?.name ?? "Choose a list"} ▾</Text>
          </Pressable>
          {list ? <Pressable accessibilityRole="button" accessibilityLabel="List options" accessibilityState={{ expanded: showListActions }}
            onPress={() => { setShowListActions((current) => !current); setShowLists(false); }} style={styles.optionsButton}>
            <Text style={styles.optionsText}>•••</Text>
          </Pressable> : null}
        </View>
        {loadingLists ? <ActivityIndicator accessibilityLabel="Loading grocery lists" color="#35644f" /> : null}
        {(showLists || (!list && !loadingDetail && !loadingLists)) ? <View style={styles.panel}>
          <Text style={styles.panelTitle}>Your lists</Text>
          {lists.map((entry) => (
            <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{ selected: list?.id === entry.id }}
              disabled={busy || loadingDetail || planLoading} onPress={() => confirmDiscard(() => { void openList(entry.id); })} style={[styles.listRow, list?.id === entry.id && styles.selectedRow]}>
              <Text style={styles.listName}>{entry.name}</Text>
              <Text style={styles.muted}>{entry.itemCount} items</Text>
            </Pressable>
          ))}
          {lists.length === 0 ? <Text style={styles.muted}>Create a list to start shopping.</Text> : null}
          <TextInput accessibilityLabel="New grocery list name" editable={!busy} maxLength={100}
            onChangeText={setNewListName} placeholder="New list name" style={styles.input} value={newListName} />
          <Pressable accessibilityRole="button" disabled={busy || loadingLists || loadingDetail || planLoading} onPress={() => confirmDiscard(() => { void createList(); })} style={styles.action}>
            <Text style={styles.actionText}>Create list</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy || loadingLists} onPress={() => void refreshLists()} style={styles.textButton}>
            <Text style={styles.secondaryText}>Refresh lists</Text>
          </Pressable>
        </View> : null}
        {showListActions && list ? <View style={styles.panel}>
          <Pressable accessibilityRole="button" onPress={() => setShowRename((current) => !current)} style={styles.menuRow}><Text style={styles.secondaryText}>Rename list</Text></Pressable>
          {showRename ? <View style={styles.row}>
            <TextInput accessibilityLabel="Rename grocery list" editable={!busy} maxLength={100} onChangeText={setRenameName}
              style={[styles.input, styles.flex]} value={renameName} />
            <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={() => void renameList()} style={styles.action}><Text style={styles.actionText}>Save</Text></Pressable>
          </View> : null}
          <Pressable accessibilityRole="button" disabled={busy || loadingDetail} onPress={() => confirmDiscard(() => { void reloadList(); setShowListActions(false); })} style={styles.menuRow}><Text style={styles.secondaryText}>Reload current list</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy || loadingLists} onPress={() => void refreshLists()} style={styles.menuRow}><Text style={styles.secondaryText}>Refresh lists</Text></Pressable>
          <Pressable accessibilityRole="button" disabled={busy || sourcesLoading} onPress={() => { refreshSources(); setShowListActions(false); }} style={styles.menuRow}><Text style={styles.secondaryText}>Refresh recipes and pantry</Text></Pressable>
        </View> : null}
        {loadingDetail ? <ActivityIndicator accessibilityLabel="Loading grocery list" color="#35644f" /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {conflict && list ? <Pressable accessibilityRole="button" disabled={loadingDetail} onPress={() => confirmDiscard(() => { void reloadList(); })} style={styles.secondary}>
          <Text style={styles.secondaryText}>Reload and discard draft</Text>
        </Pressable> : null}
        {list ? <View style={styles.segmented}>
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: view === "shop" }} onPress={() => setView("shop")} style={[styles.segment, view === "shop" && styles.selectedSegment]}><Text style={view === "shop" ? styles.selectedSegmentText : styles.segmentText}>Shop</Text></Pressable>
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: view === "build" }} onPress={() => { setView("build"); if (view !== "build") void refreshPreview(list); }} style={[styles.segment, view === "build" && styles.selectedSegment]}><Text style={view === "build" ? styles.selectedSegmentText : styles.segmentText}>Build list</Text></Pressable>
        </View> : null}
        {pendingSources && list ? <View style={styles.form}>
          <Text style={styles.label}>Pending source change</Text>
          <Text style={styles.muted}>Your choice to {pendingSources.label} has not been saved. Review the latest list, then repeat the change.</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setPendingSources(null)}><Text style={styles.removeText}>Discard pending choice</Text></Pressable>
        </View> : null}
        {list && view === "build" ? <View style={styles.detail}>
          <Text style={styles.heading}>Build your list</Text>
          <Text style={styles.muted}>Choose sources for this list. Items update as you add or remove them.</Text>
          {sourcesLoading ? <ActivityIndicator accessibilityLabel="Loading recipe and pantry choices" color="#35644f" /> : null}
          {sourcesError ? <Text accessibilityRole="alert" style={styles.error}>{sourcesError}</Text> : null}
          {sourcesError ? <Pressable accessibilityRole="button" disabled={busy || sourcesLoading} onPress={refreshSources} style={styles.secondary}>
            <Text style={styles.secondaryText}>Retry sources</Text>
          </Pressable> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.buildSections}>
            {([ ["plan", "Meal plan"], ["recipes", "Recipes"], ["pantry", "Pantry"], ["ideas", "Ideas"] ] as const).map(([key, label]) => (
              <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: buildSection === key }} onPress={() => setBuildSection(key)}
                style={[styles.buildSection, buildSection === key && styles.selectedBuildSection]}>
                <Text style={buildSection === key ? styles.selectedSegmentText : styles.segmentText}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {buildSection === "plan" ? <>
          <Text style={styles.label}>Import a meal plan</Text>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" disabled={busy || planLoading} onPress={() => setWeekStart((current) => shiftCalendarDate(current, -7))} style={styles.secondary}>
              <Text style={styles.secondaryText}>← Week</Text>
            </Pressable>
            <Text style={styles.muted}>{formatDayLabel(weekStart, 0)}</Text>
            <Pressable accessibilityRole="button" disabled={busy || planLoading} onPress={() => setWeekStart((current) => shiftCalendarDate(current, 7))} style={styles.secondary}>
              <Text style={styles.secondaryText}>Week →</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" disabled={busy || conflict || planLoading || sourcesLoading} onPress={() => void importWeek()} style={styles.action}>
            <Text style={styles.actionText}>{planLoading ? "Loading plan…" : "Import selected week"}</Text>
          </Pressable>
          {list.importedWeeklyPlanId ? <View style={styles.row}>
            <Text style={styles.muted}>{plannedRecipeCount} planned recipe {plannedRecipeCount === 1 ? "selection" : "selections"} in this list</Text>
            <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={removeImportedWeek}><Text style={styles.removeText}>Remove plan</Text></Pressable>
          </View> : null}
          </> : null}
          {buildSection === "recipes" ? <>
          <Text style={styles.label}>Recipes added separately</Text>
          {manualRecipes.length === 0 ? <Text style={styles.muted}>No recipes added separately.</Text> : null}
          {manualRecipes.map((recipe) => <View key={recipe.recipeId} style={styles.itemRow}>
            <Text style={[styles.itemName, styles.flex]}>{recipesById.get(recipe.recipeId)?.name ?? "Recipe unavailable"}</Text>
            <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={() => removeRecipe(recipe.recipeId)}><Text style={styles.removeText}>Remove</Text></Pressable>
          </View>)}
          <TextInput accessibilityLabel="Search recipes to add" editable={!busy && !sourcesLoading} onChangeText={setRecipeQuery}
            placeholder="Search recipes to add" style={styles.input} value={recipeQuery} />
          {!sourcesLoading && !sourcesError && visibleRecipes.length === 0 ? <Text style={styles.muted}>No recipes match.</Text> : null}
          {!sourcesLoading && !sourcesError ? visibleRecipes.map((recipe) => <View key={recipe.id} style={styles.itemRow}>
            <Text style={[styles.itemName, styles.flex]}>{recipe.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Add ${recipe.name} to grocery list`} disabled={busy || conflict || list.recipes.length >= 200}
              onPress={() => addRecipe(recipe.id)}><Text style={styles.secondaryText}>Add</Text></Pressable>
          </View>) : null}
          </> : null}
          {buildSection === "pantry" ? <>
          <Text style={styles.label}>Pantry items to include</Text>
          <Text style={styles.muted}>Selected pantry stock is considered when calculating what to buy.</Text>
          <TextInput accessibilityLabel="Search pantry items to include" editable={!busy && !sourcesLoading} onChangeText={setPantryQuery}
            placeholder="Search pantry items" style={styles.input} value={pantryQuery} />
          {!sourcesLoading && !sourcesError && visiblePantryItems.length === 0 ? <Text style={styles.muted}>No pantry items match.</Text> : null}
          {!sourcesLoading && !sourcesError ? visiblePantryItems.map((item) => <View key={item.id} style={styles.itemRow}>
            <Text style={[styles.itemName, styles.flex]}>{item.name}</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedPantry.has(item.id) }}
              accessibilityLabel={`${selectedPantry.has(item.id) ? "Remove" : "Include"} ${item.name} ${selectedPantry.has(item.id) ? "from" : "in"} grocery sources`}
              disabled={busy || conflict} onPress={() => togglePantryItem(item.id)}>
              <Text style={selectedPantry.has(item.id) ? styles.removeText : styles.secondaryText}>{selectedPantry.has(item.id) ? "Remove" : "Include"}</Text>
            </Pressable>
          </View>) : null}
          </> : null}
          {buildSection === "ideas" ? <>
          <Text style={styles.heading}>Recipe ideas</Text>
          {previewError ? <Text accessibilityRole="alert" style={styles.error}>{previewError}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void refreshPreview(list)} style={styles.secondary}>
            <Text style={styles.secondaryText}>Refresh suggestions</Text>
          </Pressable>
          {!previewError && recommendations.length === 0 ? <Text style={styles.muted}>No matching recipe ideas yet.</Text> : null}
          {recommendations.filter((item) => !list.recipes.some((selected) => selected.recipeId === item.recipeId)).slice(0, 5).map((item) =>
            <View key={item.recipeId} style={styles.itemRow}>
              <View style={styles.flex}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.muted}>{item.pantryCoveredNames.length + item.groceryOverlapNames.length} ingredients covered · {item.missingNames.length} missing</Text>
              </View>
              <Pressable accessibilityRole="button" disabled={busy || conflict || list.recipes.length >= 200} onPress={() => addRecipe(item.recipeId)}>
                <Text style={styles.secondaryText}>Add</Text>
              </Pressable>
            </View>)}
          </> : null}
        </View> : null}
        {list && view === "shop" ? <View style={styles.detail}>
          <View style={styles.shopHeading}>
            <Text style={styles.heading}>To buy</Text>
            <Text style={styles.muted}>{uncheckedItems.length} remaining</Text>
          </View>
          {uncheckedItems.length === 0 ? <View style={styles.emptyCard}>
            <Text style={styles.itemName}>{checkedItems.length ? "Everything is checked off" : "Your list is empty"}</Text>
            <Text style={styles.muted}>{checkedItems.length ? "You can review completed items below." : "Add an item or use Build list to bring in a meal plan and recipes."}</Text>
          </View> : null}
          {uncheckedItems.map(renderShopItem)}
          {checkedItems.length > 0 ? <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showCompleted }} onPress={() => setShowCompleted((current) => !current)} style={styles.completedToggle}>
              <Text style={styles.secondaryText}>{showCompleted ? "Hide" : "Show"} completed ({checkedItems.length})</Text>
            </Pressable>
            {showCompleted ? checkedItems.map(renderShopItem) : null}
          </> : null}
        </View> : null}
      </ScrollView>
      {list && view === "shop" ? <View style={styles.bottomBar}>
        <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={() => setShowAddItem(true)} style={[styles.bottomAction, (busy || conflict) && styles.disabled]}>
          <Text style={styles.actionText}>+ Add item</Text>
        </Pressable>
      </View> : null}
      <Modal visible={showAddItem || editingKey !== null} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => { if (!busy) { setShowAddItem(false); setEditingKey(null); } }}>
        <SafeAreaView style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.heading}>{editingKey ? "Edit item" : "Add item"}</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setShowAddItem(false); setEditingKey(null); }} style={styles.textButton}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
          </View>
          {editingKey ? <View style={styles.modalContent}>
            {editingKey.startsWith("custom:") ? <TextInput accessibilityLabel="Edit item name" editable={!busy} maxLength={200}
              onChangeText={setEditName} placeholder="Item name" style={styles.input} value={editName} />
              : <Text style={styles.muted}>Recipe and plan items keep their name. You can adjust their quantity and unit.</Text>}
            <View style={styles.row}>
              <TextInput accessibilityLabel="Edit item quantity" editable={!busy} maxLength={100} onChangeText={setEditQuantity}
                placeholder="Quantity" style={[styles.input, styles.flex]} value={editQuantity} />
              <TextInput accessibilityLabel="Edit item unit" editable={!busy} maxLength={100} onChangeText={setEditUnit}
                placeholder="Unit" style={[styles.input, styles.flex]} value={editUnit} />
            </View>
            <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={saveEdit} style={styles.modalAction}><Text style={styles.actionText}>Save item</Text></Pressable>
          </View> : <View style={styles.modalContent}>
            <TextInput accessibilityLabel="New item name" editable={!busy} maxLength={200} onChangeText={setNewItemName}
              placeholder="Item name" style={styles.input} value={newItemName} />
            <View style={styles.row}>
              <TextInput accessibilityLabel="New item quantity" editable={!busy} maxLength={100} onChangeText={setNewItemQuantity}
                placeholder="Quantity (optional)" style={[styles.input, styles.flex]} value={newItemQuantity} />
              <TextInput accessibilityLabel="New item unit" editable={!busy} maxLength={100} onChangeText={setNewItemUnit}
                placeholder="Unit (optional)" style={[styles.input, styles.flex]} value={newItemUnit} />
            </View>
            <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={addItem} style={styles.modalAction}><Text style={styles.actionText}>{busy ? "Saving…" : "Add item"}</Text></Pressable>
          </View>}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 12, padding: 20, paddingBottom: 40 },
  heading: { color: "#244c38", fontSize: 22, fontWeight: "700", marginTop: 8 },
  label: { color: "#244c38", fontSize: 15, fontWeight: "600" },
  listHeader: { alignItems: "center", flexDirection: "row", gap: 10 },
  listPicker: { flex: 1, minHeight: 58, justifyContent: "center" },
  listPickerLabel: { color: "#526354", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  listPickerName: { color: "#244c38", fontSize: 22, fontWeight: "700" },
  optionsButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  optionsText: { color: "#35644f", fontSize: 22, fontWeight: "700" },
  panel: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 10, padding: 14 },
  panelTitle: { color: "#244c38", fontSize: 18, fontWeight: "700" },
  textButton: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  menuRow: { justifyContent: "center", minHeight: 44 },
  segmented: { backgroundColor: "#e8eee7", borderRadius: 10, flexDirection: "row", padding: 4 },
  segment: { alignItems: "center", borderRadius: 8, flex: 1, justifyContent: "center", minHeight: 42 },
  selectedSegment: { backgroundColor: "#ffffff" },
  segmentText: { color: "#526354", fontSize: 15, fontWeight: "600" },
  selectedSegmentText: { color: "#244c38", fontSize: 15, fontWeight: "700" },
  buildSections: { gap: 8, paddingVertical: 2 },
  buildSection: { alignItems: "center", borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, justifyContent: "center", minHeight: 42, paddingHorizontal: 14 },
  selectedBuildSection: { backgroundColor: "#ffffff", borderColor: "#35644f" },
  shopHeading: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  emptyCard: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 5, padding: 18 },
  completedToggle: { justifyContent: "center", minHeight: 48 },
  bottomBar: { backgroundColor: "#f7f6f1", borderTopColor: "#d8e4d9", borderTopWidth: 1, paddingHorizontal: 20, paddingVertical: 10 },
  bottomAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 50 },
  disabled: { opacity: 0.5 },
  modalScreen: { backgroundColor: "#f7f6f1", flex: 1, gap: 18, padding: 20 },
  modalHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  modalContent: { gap: 12 },
  modalAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 48 },
  row: { alignItems: "center", flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  input: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontSize: 16, minHeight: 46, paddingHorizontal: 12 },
  action: { alignItems: "center", alignSelf: "flex-start", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 46, paddingHorizontal: 14 },
  actionText: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
  secondary: { alignItems: "center", alignSelf: "flex-start", borderColor: "#35644f", borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  secondaryText: { color: "#35644f", fontSize: 15, fontWeight: "600" },
  muted: { color: "#526354", fontSize: 14 },
  error: { color: "#a12f2f", fontSize: 15, lineHeight: 21 },
  listRow: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 10, borderWidth: 1, gap: 3, padding: 12 },
  selectedRow: { borderColor: "#35644f", borderWidth: 2 },
  listName: { color: "#244c38", fontSize: 17, fontWeight: "600" },
  detail: { gap: 10, marginTop: 12 },
  itemRow: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  checkbox: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  checkText: { color: "#35644f", fontSize: 28 },
  itemName: { color: "#263d2d", fontSize: 16, fontWeight: "600" },
  checked: { textDecorationLine: "line-through" },
  smallAction: { borderColor: "#35644f", borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  form: { backgroundColor: "#edf1e9", borderRadius: 10, gap: 8, padding: 12 },
  removeText: { color: "#a12f2f", fontSize: 15, fontWeight: "600", paddingVertical: 6 },
});
