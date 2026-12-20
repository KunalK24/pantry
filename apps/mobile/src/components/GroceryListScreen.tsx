import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { useFocusEffect } from "expo-router";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Alert, Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, getJson, patchJson, peekJson, postJson, putJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import GroceryBuildRow from "@/components/GroceryBuildRow";
import GroceryShopRow from "@/components/GroceryShopRow";
import RecipeCover from "@/components/RecipeCover";
import { createCheckSync, type CheckFailure, type CheckSyncResult } from "@/grocery/check-sync";
import {
  isGroceryItemCheck, isGroceryListResponse, isGroceryListsResponse, isGroceryPreviewResponse, type GroceryItem,
  type GroceryList, type GroceryListSummary, type GroceryPreviewLine, type GroceryRecipe,
  type GroceryRecommendation, isGroceryTransferResponse,
} from "@/grocery/list";
import { isPantryResponse, isValidPantryDate, pantryLocations, type PantryItem, type PantryLocation } from "@/pantry/item";
import { currentWeekStart, formatDayLabel, isWeeklyPlanResponse, shiftCalendarDate, type WeeklyPlan } from "@/meal-planner/plan";
import { filterRecipes, isRecipeList, type RecipeSummary } from "@/recipes/recipe";
import { sansFont, serifFont } from "@/theme/typography";

const listPath = (id: string): `/${string}` => `/api/grocery-lists/${encodeURIComponent(id)}`;
const previewPath = (id: string): `/${string}` => `/api/grocery-lists/${encodeURIComponent(id)}/preview`;
const shownQuantity = (item: GroceryItem) => item.quantityOverride ?? item.baseQuantity;
const shownUnit = (item: GroceryItem) => item.unitOverride ?? item.baseUnit;
const isManualItem = (item: GroceryItem) => item.lineKey.startsWith("custom:");
const newManualLineKey = () => `custom:${Date.now()}:${Math.random().toString(36).slice(2)}`;
const NO_PENDING_CHECKS: ReadonlyMap<string, boolean> = new Map();
const OFFLINE_RETRY_MS = 5000;
function classifyCheckError(error: unknown): CheckFailure {
  if (!(error instanceof ApiError)) return "rejected";
  if (error.kind === "network" || (error.status ?? 0) >= 500) return "offline";
  if (error.status === 409) return "conflict";
  return error.status === 404 ? "missing" : "rejected";
}
const selectedPantryIds = (list: GroceryList) => [...new Set(list.items.flatMap((item) => item.pantryItemId ? [item.pantryItemId] : []))];
const normalizedStockName = (name: string) => {
  const normalized = name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
  return ({ scallion: "green onion", scallions: "green onion", "green onions": "green onion",
    chickpeas: "chickpea", "garbanzo bean": "chickpea", "garbanzo beans": "chickpea" } as Record<string, string>)[normalized] ?? normalized;
};
let activeGroceryListId: string | null = null;
export const getActiveGroceryListId = () => activeGroceryListId;
const isMonday = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && date.getUTCDay() === 1;
};

type SourceChange = {
  key: string;
  listId: string;
  revision: number;
  recipes: GroceryRecipe[];
  selectedPantryItemIds: string[];
  importedWeeklyPlanId: string | null;
  label: string;
};

type DeletedItem = { item: GroceryItem; index: number };
type PendingUndo = { id: number; listId: string; entries: DeletedItem[] };
type TransferDraft = {
  lineKey: string;
  purchaseInstanceId: string;
  name: string;
  quantity: string;
  unit: string;
  location: PantryLocation | null;
  expiresOn: string;
  action: "create" | "merge";
  pantryItemId: string | null;
};
const normalizedItemName = (name: string) => name.trim().toLocaleLowerCase();

function LoadingEllipsis({ light = false }: { light?: boolean }) {
  const [opacity] = useState(() => new Animated.Value(0.35));
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.35, duration: 350, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.Text accessibilityLabel="Saving" style={[styles.loadingEllipsis, light && styles.loadingEllipsisLight, { opacity }]}>•••</Animated.Text>;
}

export default function GroceryListScreen({ session, initialWeekStart, initialRecipeId, initialListId }: { session: Session; initialWeekStart?: string; initialRecipeId?: string; initialListId?: string }) {
  const { clearSession } = useAuth();
  const cachedLists = peekJson("/api/grocery-lists", isGroceryListsResponse, session.token)?.lists;
  const preferredList = cachedLists?.find((entry) => entry.id === initialListId) ??
    cachedLists?.find((entry) => entry.id === activeGroceryListId) ?? cachedLists?.[0];
  const cachedList = preferredList ? peekJson(listPath(preferredList.id), isGroceryListResponse, session.token)?.list ?? null : null;
  const [lists, setLists] = useState<GroceryListSummary[]>(() => cachedLists ?? []);
  const [savedList, setSavedList] = useState<GroceryList | null>(() => cachedList);
  const [pendingChecks, setPendingChecks] = useState(NO_PENDING_CHECKS);
  const [checksOffline, setChecksOffline] = useState(false);
  // Show ticks at once, before the server confirms them.
  const list = useMemo(() => savedList && pendingChecks.size > 0 ? {
    ...savedList,
    items: savedList.items.map((item) => ({ ...item, checked: pendingChecks.get(item.lineKey) ?? item.checked })),
  } : savedList, [pendingChecks, savedList]);
  const [loadingLists, setLoadingLists] = useState(() => !cachedLists);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [view, setView] = useState<"shop" | "build">(initialRecipeId || (initialWeekStart && isMonday(initialWeekStart)) ? "build" : "shop");
  const [showAllBuildItems, setShowAllBuildItems] = useState(false);
  const [justImportedWeek, setJustImportedWeek] = useState(false);
  const [recentlyAddedKeys, setRecentlyAddedKeys] = useState<string[]>([]);
  const [buildSection, setBuildSection] = useState<"plan" | "recipes" | "manual" | null>(initialRecipeId ? "recipes" : initialWeekStart ? "plan" : null);
  const [showIdeas, setShowIdeas] = useState(false);
  const [showAllRecommendations, setShowAllRecommendations] = useState(false);
  const [showLists, setShowLists] = useState(false);
  const [showCreateList, setShowCreateList] = useState(false);
  const [nameDialogError, setNameDialogError] = useState<string | null>(null);
  const [showAddItem, setShowAddItem] = useState(false);
  const [showRename, setShowRename] = useState(false);
  const [renameName, setRenameName] = useState("");
  const [newItemName, setNewItemName] = useState("");
  const [newItemQuantity, setNewItemQuantity] = useState("");
  const [newItemUnit, setNewItemUnit] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [recipes, setRecipes] = useState<RecipeSummary[]>(() => peekJson("/api/recipes", isRecipeList, session.token)?.recipes ?? []);
  const [sourcesLoading, setSourcesLoading] = useState(() => !peekJson("/api/recipes", isRecipeList, session.token));
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [recipeQuery, setRecipeQuery] = useState("");
  const [weekStart, setWeekStart] = useState(initialWeekStart && isMonday(initialWeekStart) ? initialWeekStart : currentWeekStart);
  const [planLoading, setPlanLoading] = useState(false);
  const [weekPreviewResult, setWeekPreviewResult] = useState<{ weekStart: string; plan: WeeklyPlan | null; error: string | null } | null>(null);
  const [previewLines, setPreviewLines] = useState<GroceryPreviewLine[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>(() =>
    peekJson("/api/pantry-items", isPantryResponse, session.token)?.items ?? []);
  const [pantryItemsError, setPantryItemsError] = useState(false);
  const [recommendations, setRecommendations] = useState<GroceryRecommendation[]>([]);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferDrafts, setTransferDrafts] = useState<TransferDraft[]>([]);
  const [transferTargets, setTransferTargets] = useState<PantryItem[]>([]);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [pendingSources, setPendingSources] = useState<SourceChange | null>(null);
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);
  const [undoSaving, setUndoSaving] = useState(false);
  const undoId = useRef(0);
  const previewRequest = useRef(0);
  const sourceRequest = useRef(0);
  const appliedRecipeHandoff = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const currentListRef = useRef<GroceryList | null>(cachedList);
  const setList = useCallback((next: GroceryList | null) => {
    const current = currentListRef.current;
    // A slow response must not bring back a version from before a newer save.
    if (next && current && next.id === current.id && next.revision < current.revision) return;
    currentListRef.current = next;
    setSavedList(next);
  }, []);

  async function exportChecklistFile(current: GroceryList) {
    const items = current.items.filter((item) => !item.dismissed);
    const markdown = [`# ${current.name.replace(/\s+/g, " ").trim()}`, "", ...items.map((item) => {
      const amount = [shownQuantity(item), shownUnit(item)].filter(Boolean).join(" ");
      return `- [${item.checked ? "x" : " "}] ${[amount, item.name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim()}`;
    }), ""].join("\n");
    try {
      if (!await Sharing.isAvailableAsync()) {
        Alert.alert("Sharing unavailable", "This device cannot share files to Notes.");
        return;
      }
      const file = new File(Paths.cache, `pantry-grocery-list-${Date.now()}.md`);
      file.create();
      file.write(markdown);
      await Sharing.shareAsync(file.uri);
    } catch {
      Alert.alert("Unable to export checklist", "Please try again.");
    }
  }

  function confirmChecklistExport(current: GroceryList) {
    Alert.alert(
      "Import checklist into Notes",
      "In the share sheet, choose Save to Files (scroll down if needed). Then open Files, touch and hold the saved file, and choose Share → Notes. Markdown checklist import requires iOS 26 or later.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Open share sheet", onPress: () => void exportChecklistFile(current) },
      ],
    );
  }

  useEffect(() => {
    if (savedList) activeGroceryListId = savedList.id;
  }, [savedList]);

  useEffect(() => {
    if (!pendingUndo || undoSaving) return;
    const timer = setTimeout(() => {
      setPendingUndo((current) => current?.id === pendingUndo.id ? null : current);
    }, 7000);
    return () => clearTimeout(timer);
  }, [pendingUndo, undoSaving]);

  useEffect(() => {
    if (buildSection !== "plan") return;
    let active = true;
    getJson(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse, session.token).then(
      ({ plan }) => { if (active) setWeekPreviewResult({ weekStart, plan, error: null }); },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) clearSession();
        else setWeekPreviewResult({ weekStart, plan: null, error: caught instanceof Error ? caught.message : "Unable to load this week's meals." });
      },
    );
    return () => { active = false; };
  }, [buildSection, clearSession, session.token, weekStart]);

  function clearItemDrafts() {
    setEditingKey(null);
    setEditName("");
    setEditQuantity("");
    setEditUnit("");
    setNewItemName("");
    setNewItemQuantity("");
    setNewItemUnit("");
  }

  function refreshSources() {
    if (busyRef.current) return;
    void loadSources();
  }

  const refreshPreview = useCallback(async (current: GroceryList) => {
    const request = ++previewRequest.current;
    setPreviewLoading(true);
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
    } finally {
      if (request === previewRequest.current) setPreviewLoading(false);
    }
  }, [clearSession, session.token]);

  // These callbacks read the list ref only while saving, never during render.
  // eslint-disable-next-line react-hooks/refs
  const checkSync = useMemo(() => createCheckSync({
    saveCheck: async (lineKey, checked) => {
      const current = currentListRef.current;
      if (!current) throw new Error("This grocery list is no longer open.");
      const result = await patchJson(`${listPath(current.id)}/items/${encodeURIComponent(lineKey)}`,
        { checked, expectedRevision: current.revision }, isGroceryItemCheck, session.token);
      const latest = currentListRef.current;
      if (latest?.id !== current.id) return;
      setList({
        ...latest,
        revision: result.revision,
        items: latest.items.map((item) => item.lineKey === lineKey ? { ...item, checked } : item),
      });
    },
    reloadList: async () => {
      const current = currentListRef.current;
      if (!current) return;
      const { list: latest } = await getJson(listPath(current.id), isGroceryListResponse, session.token, true);
      setList(latest);
      void refreshPreview(latest);
    },
    classifyError: classifyCheckError,
    onPendingChange: setPendingChecks,
  }), [refreshPreview, session.token, setList]);

  const loadSources = useCallback(async () => {
    const request = ++sourceRequest.current;
    setSourcesLoading(!peekJson("/api/recipes", isRecipeList, session.token));
    try {
      const recipeResult = await getJson("/api/recipes", isRecipeList, session.token);
      if (request !== sourceRequest.current) return;
      setRecipes(recipeResult.recipes);
      if (initialRecipeId && !appliedRecipeHandoff.current) {
        const selectedRecipe = recipeResult.recipes.find((entry) => entry.id === initialRecipeId);
        if (selectedRecipe) {
          setRecipeQuery(selectedRecipe.name);
          appliedRecipeHandoff.current = true;
        }
      }
      setSourcesError(null);
      if (currentListRef.current) void refreshPreview(currentListRef.current);
    } catch (caught) {
      if (request !== sourceRequest.current) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setSourcesError(caught instanceof Error ? caught.message : "Unable to load recipes.");
    } finally {
      if (request === sourceRequest.current) setSourcesLoading(false);
    }
  }, [clearSession, initialRecipeId, refreshPreview, session.token]);

  useFocusEffect(useCallback(() => {
    void loadSources();
    return () => { sourceRequest.current += 1; };
  }, [loadSources]));

  useFocusEffect(useCallback(() => {
    let active = true;
    void getJson("/api/pantry-items", isPantryResponse, session.token, true).then(
      ({ items }) => { if (active) { setPantryItems(items); setPantryItemsError(false); } },
      (caught: unknown) => {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) clearSession();
        else setPantryItemsError(true);
      },
    );
    return () => { active = false; };
  }, [clearSession, session.token]));

  useFocusEffect(useCallback(() => {
    const current = currentListRef.current;
    if (!current || busyRef.current) return;
    let active = true;
    getJson(listPath(current.id), isGroceryListResponse, session.token).then(({ list: latest }) => {
      if (!active || busyRef.current) return;
      setList(latest);
      setLists((previous) => previous.map((entry) => entry.id === latest.id
        ? { ...entry, itemCount: latest.items.length, updatedAt: latest.updatedAt } : entry));
      void refreshPreview(latest);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(caught instanceof Error ? caught.message : "Unable to refresh this grocery list.");
    });
    return () => { active = false; };
  }, [clearSession, refreshPreview, session.token, setList]));

  function confirmDiscard(action: () => void) {
    const hasDraft = Boolean(
      newItemName.trim() || newItemQuantity.trim() || newItemUnit.trim() || editingKey ||
      (showRename && list && renameName.trim() !== list.name) || (showCreateList && newListName.trim())
    );
    if (!hasDraft) { action(); return; }
    Alert.alert("Discard entered changes?", "Switching lists discards pending source changes and entered item or name fields.", [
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
        const preferredList = result.lists.find((entry) => entry.id === initialListId) ??
          result.lists.find((entry) => entry.id === activeGroceryListId) ?? result.lists[0];
        if (!preferredList) return;
        setLoadingDetail(!peekJson(listPath(preferredList.id), isGroceryListResponse, session.token));
        getJson(listPath(preferredList.id), isGroceryListResponse, session.token).then(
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
  }, [clearSession, initialListId, refreshPreview, session.token, setList]);

  async function recoverConflict(id: string) {
    setShowTransfer(false);
    setLoadingDetail(true);
    try {
      const result = await getJson(listPath(id), isGroceryListResponse, session.token, true);
      setList(result.list);
      setRecentlyAddedKeys([]);
      setRenameName(result.list.name);
      setShowAllRecommendations(false);
      setShowIdeas(false);
      setPendingSources(null);
      clearItemDrafts();
      setConflict(false);
      setError("This list changed on another device. The latest version is shown; please repeat your change.");
      void refreshPreview(result.list);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else {
        setList(null);
        setShowLists(true);
        setConflict(false);
        setError(caught instanceof Error ? caught.message : "Unable to load the latest list. Choose it again from your lists.");
      }
    } finally { setLoadingDetail(false); }
  }

  function handleError(caught: unknown, fallback: string) {
    if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
    if (caught instanceof ApiError && caught.status === 404) {
      setList(null);
      setPendingUndo(null);
      setRecentlyAddedKeys([]);
      setShowLists(true);
      setError("That list no longer exists. Choose another list or create one.");
      return;
    }
    if (caught instanceof ApiError && caught.status === 409) {
      setConflict(true);
      setError("This list changed on another device. Loading the latest version…");
      if (list) void recoverConflict(list.id);
      return;
    }
    setError(caught instanceof Error ? caught.message : fallback);
  }

  async function syncChecks(): Promise<CheckSyncResult> {
    const result = await checkSync.flush();
    setChecksOffline(result.status === "offline");
    if (result.status === "rejected") handleError(result.error, "Unable to save this purchase.");
    return result;
  }

  /** Finish saving ticks before another change, because both advance the list revision. */
  async function settleChecks(showError: (message: string) => void = setError): Promise<GroceryList | null> {
    const result = await syncChecks();
    if (result.status === "saved" && !result.hasReloaded) return currentListRef.current;
    if (result.status !== "rejected") showError(result.status === "offline"
      ? "Your latest ticks are not saved yet. Check your connection, then try again."
      : "This list changed on another device. The latest version is shown; please repeat your change.");
    return null;
  }

  function toggleItem(item: GroceryItem) {
    if (conflict || item.transferred) return;
    setError(null);
    checkSync.set(item.lineKey, !item.checked);
    // A change in progress saves the queue when it finishes.
    if (!busyRef.current && !checkSync.isSaving()) void syncChecks();
  }

  useEffect(() => {
    if (busy || conflict || pendingChecks.size === 0 || checkSync.isSaving()) return;
    const timer = setTimeout(() => {
      if (!busyRef.current && !checkSync.isSaving()) void syncChecks();
    }, checksOffline ? OFFLINE_RETRY_MS : 0);
    return () => clearTimeout(timer);
  });

  async function openList(id: string) {
    if (busyRef.current || loadingDetail || planLoading) return;
    if (pendingChecks.size > 0 && !await settleChecks()) return;
    setPendingUndo(null);
    setShowTransfer(false);
    previewRequest.current += 1;
    setLoadingDetail(true);
    setList(null);
    setRecentlyAddedKeys([]);
    setShowAllBuildItems(false);
    setJustImportedWeek(false);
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
      setShowAllRecommendations(false);
      setShowIdeas(false);
      setView(initialRecipeId || (initialWeekStart && isMonday(initialWeekStart)) ? "build" : "shop");
      if (initialWeekStart && isMonday(initialWeekStart)) {
        setWeekStart(initialWeekStart);
        setBuildSection("plan");
      }
      setShowLists(false);
      void refreshPreview(result.list);
    } catch (caught) {
      handleError(caught, "Unable to load this list.");
    } finally { setLoadingDetail(false); }
  }

  async function createList() {
    const name = newListName.trim();
    if (!name || name.length > 100) { setNameDialogError("Enter a list name up to 100 characters."); return; }
    if (busyRef.current || loadingLists || loadingDetail) return;
    busyRef.current = true; setBusy(true); setNameDialogError(null);
    try {
      if (list && !await settleChecks(setNameDialogError)) return;
      const created = await postJson("/api/grocery-lists", { name }, isGroceryListResponse, session.token);
      setNewListName("");
      setList(created.list);
      setPendingUndo(null);
      setPreviewLines([]);
      setRecentlyAddedKeys([]);
      setShowAllBuildItems(false);
      setJustImportedWeek(false);
      setRenameName(created.list.name);
      setShowAllRecommendations(false);
      setShowIdeas(false);
      setView(initialRecipeId || (initialWeekStart && isMonday(initialWeekStart)) ? "build" : "shop");
      if (initialWeekStart && isMonday(initialWeekStart)) {
        setWeekStart(initialWeekStart);
        setBuildSection("plan");
      }
      setShowLists(false);
      setShowCreateList(false);
      setConflict(false);
      setError(null);
      setPendingSources(null);
      clearItemDrafts();
      setLists((current) => [{ id: created.list.id, name: created.list.name, updatedAt: created.list.updatedAt, itemCount: 0 }, ...current]);
      void refreshPreview(created.list);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setNameDialogError(caught instanceof Error ? caught.message : "Unable to create this list.");
    }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function renameList() {
    if (!list || busyRef.current) return;
    const name = renameName.trim();
    if (!name || name.length > 100) { setNameDialogError("Enter a list name up to 100 characters."); return; }
    if (name === list.name) { setShowRename(false); return; }
    busyRef.current = true; setBusy(true); setNameDialogError(null);
    try {
      const current = await settleChecks(setNameDialogError);
      if (!current) return;
      const result = await patchJson(listPath(current.id), { name, expectedRevision: current.revision }, isGroceryListResponse, session.token);
      setList(result.list);
      setShowRename(false);
      setError(null);
      setLists((current) => current.map((item) => item.id === result.list.id
        ? { ...item, name: result.list.name, updatedAt: result.list.updatedAt } : item));
    } catch (caught) {
      if (caught instanceof ApiError && (caught.status === 401 || caught.status === 409 || caught.status === 404)) {
        setShowRename(false);
        handleError(caught, "Unable to rename this list.");
      } else setNameDialogError(caught instanceof Error ? caught.message : "Unable to rename this list.");
    }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function saveItems(items: GroceryItem[], onSaved?: () => void) {
    if (!list || busyRef.current || conflict) return false;
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const current = await settleChecks();
      if (!current) return false;
      const latestChecks = new Map(current.items.map((item) => [item.lineKey, item.checked]));
      const result = await putJson(listPath(current.id), {
        expectedRevision: current.revision,
        importedWeeklyPlanId: current.importedWeeklyPlanId,
        recipes: current.recipes,
        items: items.map((item) => ({ ...item, checked: latestChecks.get(item.lineKey) ?? item.checked })),
      }, isGroceryListResponse, session.token);
      setList(result.list);
      const previousKeys = new Set(current.items.map((item) => item.lineKey));
      setRecentlyAddedKeys(result.list.items.filter((item) => !previousKeys.has(item.lineKey)).map((item) => item.lineKey));
      setLists((previous) => previous.map((item) => item.id === result.list.id
        ? { ...item, itemCount: result.list.items.length, updatedAt: result.list.updatedAt } : item));
      onSaved?.();
      void refreshPreview(result.list);
      return true;
    } catch (caught) { handleError(caught, "Unable to save this list."); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function applySources(change: SourceChange) {
    if (!list || list.id !== change.listId || list.revision !== change.revision) {
      setError("The grocery list changed. Review its latest sources, then choose again.");
      return;
    }
    if (busyRef.current || conflict) return;
    if (change.recipes.length > 200) { setError("A grocery list can include at most 200 recipe selections."); return; }
    setPendingSources(change);
    busyRef.current = true; setBusy(true); setError(null);
    try {
      const current = await settleChecks();
      if (!current) return;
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
      const previousKeys = new Set(current.items.map((item) => item.lineKey));
      setRecentlyAddedKeys(result.list.items.filter((item) => !previousKeys.has(item.lineKey)).map((item) => item.lineKey));
      setLists((previous) => previous.map((item) => item.id === result.list.id
        ? { ...item, itemCount: result.list.items.length, updatedAt: result.list.updatedAt } : item));
      previewRequest.current += 1;
      setPreviewLines(preview.lines);
      setRecommendations(preview.recommendations);
      setPreviewError(null);
      setPreviewLoading(false);
      setPendingSources(null);
      setConflict(false);
      setError(null);
      if (change.label === "import this meal plan") {
        setJustImportedWeek(true);
        setBuildSection(null);
        setView("build");
      } else setJustImportedWeek(false);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) {
        setPendingSources(null);
        setSourcesLoading(true);
        void loadSources();
        setError("A selected recipe, pantry item, or meal plan is unavailable. Choices are updating; try again.");
      } else {
        handleError(caught, `Unable to ${change.label}.`);
      }
    } finally { setPendingSources(null); busyRef.current = false; setBusy(false); }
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
        key: "plan",
        listId: current.id,
        revision: current.revision,
        recipes: [
          ...current.recipes.filter((recipe) => recipe.source === "MANUAL"),
          ...plan.meals.map((meal) => ({ recipeId: meal.recipeId, source: "WEEKLY_PLAN" as const, plannedServings: meal.plannedServings })),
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
        key: "plan",
        listId: current.id,
        revision: current.revision,
        recipes: current.recipes.filter((recipe) => recipe.source === "MANUAL"),
        selectedPantryItemIds: selectedPantryIds(current), importedWeeklyPlanId: null,
        label: "remove the imported plan",
      }); } },
    ]);
  }

  function addRecipe(recipeId: string) {
    if (!list || busyRef.current || list.recipes.length >= 200) return;
    void applySources({
      key: `recipe:${recipeId}`,
      listId: list.id,
      revision: list.revision,
      recipes: [...list.recipes, { recipeId, source: "MANUAL", plannedServings: null }],
      selectedPantryItemIds: selectedPantryIds(list), importedWeeklyPlanId: list.importedWeeklyPlanId,
      label: "add this recipe",
    });
  }

  function removeRecipe(recipeId: string) {
    if (!list || busyRef.current) return;
    const index = list.recipes.findIndex((recipe) => recipe.recipeId === recipeId && recipe.source === "MANUAL");
    if (index < 0) return;
    void applySources({
      key: `recipe:${recipeId}`,
      listId: list.id,
      revision: list.revision,
      recipes: list.recipes.filter((_, occurrenceIndex) => occurrenceIndex !== index),
      selectedPantryItemIds: selectedPantryIds(list), importedWeeklyPlanId: list.importedWeeklyPlanId,
      label: "remove this recipe",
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
    void saveItems([...list.items, item], () => { setNewItemName(""); setNewItemQuantity(""); setNewItemUnit(""); setShowAddItem(false); setBuildSection(null); });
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
    const manual = isManualItem(item);
    const changed: GroceryItem = manual ? {
      ...item, name, baseQuantity: quantity, baseUnit: unit, quantityOverride: null, unitOverride: null,
    } : {
      ...item,
      quantityOverride: quantity === item.baseQuantity ? null : quantity,
      unitOverride: unit === item.baseUnit ? null : unit,
    };
    void saveItems(list.items.map((row) => row.lineKey === editingKey ? changed : row), () => setEditingKey(null));
  }

  async function deleteItem(item: GroceryItem): Promise<boolean> {
    if (!list) return false;
    const listId = list.id;
    const index = list.items.findIndex((row) => row.lineKey === item.lineKey);
    if (index < 0) return false;
    const items = isManualItem(item)
      ? list.items.filter((row) => row.lineKey !== item.lineKey)
      : list.items.map((row) => row.lineKey === item.lineKey ? { ...row, dismissed: true } : row);
    const saved = await saveItems(items);
    if (saved) setPendingUndo((current) => ({
      id: ++undoId.current,
      listId,
      entries: [...(current?.listId === listId ? current.entries : []), { item, index }],
    }));
    return saved;
  }

  async function undoDelete() {
    const pending = pendingUndo;
    if (!pending || busyRef.current || conflict || currentListRef.current?.id !== pending.listId) return;
    busyRef.current = true;
    setBusy(true);
    setUndoSaving(true);
    setError(null);
    try {
      if (!await settleChecks()) return;
      const { list: latest } = await getJson(listPath(pending.listId), isGroceryListResponse, session.token, true);
      if (currentListRef.current?.id !== pending.listId) {
        setPendingUndo(null);
        return;
      }
      const items = [...latest.items];
      let restored = 0;
      let unavailable = 0;
      for (const { item, index } of [...pending.entries].sort((a, b) => a.index - b.index)) {
        const currentIndex = items.findIndex((row) => row.lineKey === item.lineKey);
        if (currentIndex >= 0) {
          if (items[currentIndex].dismissed) {
            // Keep any newer quantity or checked edits; only reverse the deletion.
            items[currentIndex] = { ...items[currentIndex], dismissed: false };
            restored += 1;
          }
        } else if (isManualItem(item) && items.length < 1000) {
          items.splice(Math.min(index, items.length), 0, item);
          restored += 1;
        } else {
          unavailable += 1;
        }
      }
      if (restored === 0) {
        setPendingUndo(null);
        setError(unavailable ? "These items changed and can no longer be restored." : "These items are already on your list.");
        return;
      }
      const { list: saved } = await putJson(listPath(latest.id), {
        expectedRevision: latest.revision,
        importedWeeklyPlanId: latest.importedWeeklyPlanId,
        recipes: latest.recipes,
        items,
      }, isGroceryListResponse, session.token);
      setList(saved);
      setLists((current) => current.map((entry) => entry.id === saved.id
        ? { ...entry, itemCount: saved.items.length, updatedAt: saved.updatedAt } : entry));
      setPendingUndo(null);
      setError(unavailable ? `${restored} restored. ${unavailable} could not be restored because the list changed.` : null);
      void refreshPreview(saved);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setError("This list changed while restoring items. Tap Undo again to retry.");
      } else if (caught instanceof ApiError && caught.status === 400) {
        setPendingUndo(null);
        setError("These items can no longer be restored because their sources changed.");
      } else {
        handleError(caught, "Unable to restore these items. Tap Undo to retry.");
        if (caught instanceof ApiError && (caught.status === 401 || caught.status === 404)) setPendingUndo(null);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
      setUndoSaving(false);
    }
  }

  async function openTransferReview() {
    if (!list || busyRef.current) return;
    busyRef.current = true; setBusy(true); setTransferError(null);
    try {
      const current = await settleChecks();
      const eligible = current?.items.filter((item) => item.checked && !item.dismissed && !item.transferred && item.purchaseInstanceId) ?? [];
      if (!eligible.length) return;
      const { items } = await getJson("/api/pantry-items", isPantryResponse, session.token, true);
      setPantryItems(items);
      setPantryItemsError(false);
      setTransferTargets(items);
      setTransferDrafts(eligible.map((item) => ({
        lineKey: item.lineKey, purchaseInstanceId: item.purchaseInstanceId!, name: item.name,
        quantity: shownQuantity(item), unit: shownUnit(item), location: null, expiresOn: "",
        action: "create", pantryItemId: null,
      })));
      setShowTransfer(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(caught instanceof Error ? caught.message : "Unable to load pantry items for review.");
    } finally { busyRef.current = false; setBusy(false); }
  }

  function updateTransferDraft(lineKey: string, update: Partial<TransferDraft>) {
    setTransferDrafts((drafts) => drafts.map((draft) => draft.lineKey === lineKey ? { ...draft, ...update } : draft));
    setTransferError(null);
  }

  async function confirmTransfer() {
    if (!list || busyRef.current || !transferDrafts.length) return;
    const invalid = transferDrafts.find((draft) => !draft.quantity.trim() ||
      (draft.expiresOn.trim() && !isValidPantryDate(draft.expiresOn.trim())) ||
      (draft.action === "merge" && !draft.pantryItemId));
    if (invalid) { setTransferError(`Review quantity, expiration date, and matching pantry item for ${invalid.name}.`); return; }
    const current = list;
    busyRef.current = true; setBusy(true); setTransferError(null);
    try {
      const result = await postJson(`${listPath(current.id)}/transfer-to-pantry`, {
        expectedRevision: current.revision,
        shoppingCycle: current.shoppingCycle ?? 1,
        items: transferDrafts.map((draft) => ({
          lineKey: draft.lineKey, purchaseInstanceId: draft.purchaseInstanceId,
          quantity: draft.quantity.trim(), unit: draft.unit.trim(), location: draft.location,
          expiresOn: draft.expiresOn.trim() || null, action: draft.action,
          ...(draft.action === "merge" ? { pantryItemId: draft.pantryItemId } : {}),
        })),
      }, isGroceryTransferResponse, session.token);
      setList(result.list);
      setPantryItems((current) => {
        const changed = new Set(result.pantryItems.map((item) => item.id));
        return [...current.filter((item) => !changed.has(item.id)), ...result.pantryItems];
      });
      setPantryItemsError(false);
      setShowTransfer(false);
      setError(null);
      Alert.alert("Added to pantry", `${result.transferred.length} purchased ${result.transferred.length === 1 ? "item was" : "items were"} added.`);
      void refreshPreview(result.list);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setShowTransfer(false);
        void recoverConflict(current.id);
      } else if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setTransferError(caught instanceof Error ? caught.message : "Unable to add items to pantry. Review and try again.");
    } finally { busyRef.current = false; setBusy(false); }
  }

  function startNewShoppingTrip() {
    if (!list || busyRef.current) return;
    Alert.alert("Start a new shopping trip?", "Purchased checkboxes will reset. Items already added to your pantry will stay there.", [
      { text: "Cancel", style: "cancel" },
      { text: "Start new trip", onPress: () => { void (async () => {
        busyRef.current = true; setBusy(true); setError(null);
        try {
          const current = await settleChecks();
          if (!current) return;
          const result = await postJson(`${listPath(current.id)}/shopping-cycle`,
            { expectedRevision: current.revision }, isGroceryListResponse, session.token);
          setList(result.list);
          void refreshPreview(result.list);
        } catch (caught) { handleError(caught, "Unable to start a new shopping trip."); }
        finally { busyRef.current = false; setBusy(false); }
      })(); } },
    ]);
  }

  const activeItems = list?.items.filter((item) => !item.dismissed) ?? [];
  const previewById = new Map(previewLines.map((line) => [line.id, line]));
  const hasPantryCheck = (item: GroceryItem) => Boolean(previewById.get(item.lineKey)?.pantryCheck);
  const uncheckedItems = activeItems.filter((item) => !item.checked)
    .sort((left, right) => Number(hasPantryCheck(right)) - Number(hasPantryCheck(left)));
  const checkedItems = activeItems.filter((item) => item.checked);
  const transferEligible = checkedItems.filter((item) => !item.transferred && item.purchaseInstanceId);
  const listComplete = activeItems.length > 0 && uncheckedItems.length === 0;
  const purchasedPercent = activeItems.length ? Math.round(checkedItems.length / activeItems.length * 100) : 0;
  const recentKeys = new Set(recentlyAddedKeys);
  const buildItems = [
    ...activeItems.filter((item) => recentKeys.has(item.lineKey)),
    ...activeItems.filter((item) => !recentKeys.has(item.lineKey)),
  ];
  const pendingSourceKey = busy ? pendingSources?.key : null;
  const plannedRecipeCount = list?.recipes.filter((recipe) => recipe.source === "WEEKLY_PLAN").length ?? 0;
  const weekPreview = weekPreviewResult?.weekStart === weekStart ? weekPreviewResult.plan : null;
  const weekPreviewError = weekPreviewResult?.weekStart === weekStart ? weekPreviewResult.error : null;
  const weekPreviewLoading = buildSection === "plan" && weekPreviewResult?.weekStart !== weekStart;
  const recipesById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const visibleRecipes = filterRecipes(recipes, recipeQuery).slice(0, recipeQuery.trim() ? 20 : 6);
  const availableRecommendations = recommendations.filter((item) =>
    !list?.recipes.some((selected) => selected.recipeId === item.recipeId))
    .sort((a, b) => {
      const aCoverage = (a.pantryCoveredNames.length + a.groceryOverlapNames.length) / Math.max(a.total, 1);
      const bCoverage = (b.pantryCoveredNames.length + b.groceryOverlapNames.length) / Math.max(b.total, 1);
      return bCoverage - aCoverage || a.missingNames.length - b.missingNames.length;
    });
  const closeRecommendations = availableRecommendations.filter((item) =>
    (item.pantryCoveredNames.length + item.groceryOverlapNames.length) / Math.max(item.total, 1) >= 0.5);
  const visibleRecommendations = showAllRecommendations ? availableRecommendations : closeRecommendations.slice(0, 3);
  const pantryAmountsByName = new Map<string, string[]>();
  for (const item of pantryItems) {
    const name = normalizedStockName(item.normalizedName ?? item.name);
    const amounts = pantryAmountsByName.get(name) ?? [];
    amounts.push(item.quantity ? [item.quantity, item.unit].filter(Boolean).join(" ") : "quantity not set");
    pantryAmountsByName.set(name, amounts);
  }

  function renderShopItem(item: GroceryItem) {
    if (!list) return null;
    const recipeIds = previewById.get(item.lineKey)?.recipeIds ?? [];
    const planned = recipeIds.some((id) => list.recipes.some((entry) => entry.recipeId === id && entry.source === "WEEKLY_PLAN"));
    const sourceLabel = isManualItem(item) ? "Added manually" : planned
      ? recipeIds.length === 1 && recipesById.get(recipeIds[0]) ? `Meal plan · ${recipesById.get(recipeIds[0])!.name}` : "From meal plan"
      : recipeIds.length === 1 && recipesById.get(recipeIds[0]) ? `From ${recipesById.get(recipeIds[0])!.name}`
      : recipeIds.length > 1 ? `From ${recipeIds.length} recipes` : undefined;
    return <View key={item.lineKey} style={styles.transferItemWrap}><GroceryShopRow item={item}
      quantity={shownQuantity(item)} unit={shownUnit(item)} warning={previewById.get(item.lineKey)?.warning} sourceLabel={sourceLabel}
      pantryAmounts={pantryAmountsByName.get(normalizedStockName(item.name))}
      pantryCheck={item.checked ? undefined : previewById.get(item.lineKey)?.pantryCheck}
      disabled={busy || conflict || Boolean(item.transferred)} toggleDisabled={conflict || Boolean(item.transferred)}
      onToggle={() => toggleItem(item)}
      onEdit={() => startEdit(item)}
      onDelete={() => deleteItem(item)} />
      {item.transferred ? <Text style={styles.transferredLabel}>Added to pantry this trip</Text> : null}
    </View>;
  }

  function renderBuildItem(item: GroceryItem) {
    return <GroceryBuildRow key={item.lineKey} item={item} pantryAmounts={pantryAmountsByName.get(normalizedStockName(item.name))}
      // The ref in deleteItem is read when this press callback runs, never during render.
      // eslint-disable-next-line react-hooks/refs
      disabled={busy || conflict} onDelete={() => deleteItem(item)} />;
  }

  return (
    <SafeAreaView edges={["left", "right"]} style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.listHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose grocery list" accessibilityState={{ expanded: showLists }}
            onPress={() => setShowLists((current) => !current)} style={styles.listPicker}>
            <Text style={styles.listPickerLabel}>CURRENT LIST</Text>
            <View style={styles.listPickerNameRow}>
              <Text numberOfLines={1} style={styles.listPickerName}>{list?.name ?? "Choose a list"}</Text>
              <Text style={[styles.sourceChoiceArrow, showLists && styles.expandedChevron]}>›</Text>
            </View>
          </Pressable>
          {list ? <Pressable accessibilityRole="button" accessibilityLabel="Rename list" disabled={busy || conflict}
            onPress={() => { setRenameName(list.name); setNameDialogError(null); setShowRename(true); setShowLists(false); }} style={styles.optionsButton}>
            <SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} tintColor="#35644f" size={22} />
          </Pressable> : null}
          {list && Platform.OS === "ios" ? <Pressable accessibilityRole="button" accessibilityLabel="Export checklist file for Notes" disabled={busy || conflict || loadingDetail || activeItems.length === 0}
            onPress={() => confirmChecklistExport(list)} style={[styles.optionsButton, (busy || conflict || loadingDetail || activeItems.length === 0) && styles.disabled]}>
            <SymbolView name="square.and.arrow.up" tintColor="#35644f" size={22} />
          </Pressable> : null}
        </View>
        {loadingLists ? <ActivityIndicator accessibilityLabel="Loading grocery lists" color="#35644f" /> : null}
        {(showLists || (!list && !loadingDetail && !loadingLists)) ? <View style={styles.panel}>
          <Text style={styles.panelTitle}>Your lists</Text>
          {!list && initialWeekStart && isMonday(initialWeekStart) ? <Text style={styles.muted}>Create a list to add your saved meal plan for the week of {formatDayLabel(initialWeekStart, 0).replace(/^\w+, /, "")}.</Text> : null}
          {lists.filter((entry) => entry.id !== list?.id).map((entry) => (
            <Pressable key={entry.id} accessibilityRole="button"
              disabled={busy || loadingDetail || planLoading} onPress={() => confirmDiscard(() => { void openList(entry.id); })} style={styles.listRow}>
              <Text style={styles.listName}>{entry.name}</Text>
            </Pressable>
          ))}
          {lists.length <= (list ? 1 : 0) ? <Text style={styles.muted}>{list ? "No other lists yet." : "Create a list to start shopping."}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || loadingLists || loadingDetail || planLoading}
            onPress={() => { setNewListName(""); setNameDialogError(null); setShowLists(false); setShowCreateList(true); }} style={styles.action}>
            <Text style={styles.actionText}>Create list</Text>
          </Pressable>
        </View> : null}
        {loadingDetail ? <ActivityIndicator accessibilityLabel="Loading grocery list" color="#35644f" /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {list && initialWeekStart && isMonday(initialWeekStart) && !justImportedWeek ? <View style={styles.handoffCard}>
          <Text style={styles.handoffTitle}>Your meal plan is ready</Text>
          <Text style={styles.muted}>Review the meals for the week of {formatDayLabel(initialWeekStart, 0).replace(/^\w+, /, "")}, then add them to {list.name}.</Text>
          <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={() => { setWeekStart(initialWeekStart); setBuildSection("plan"); }} style={styles.handoffAction}>
            <Text style={styles.actionText}>Review planned meals</Text>
          </Pressable>
        </View> : null}
        {list ? <View style={styles.segmented}>
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: view === "shop" }} onPress={() => { setView("shop"); scrollRef.current?.scrollTo({ y: 0, animated: true }); }} style={[styles.segment, view === "shop" && styles.selectedSegment]}><Text style={view === "shop" ? styles.selectedSegmentText : styles.segmentText}>Shop</Text></Pressable>
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: view === "build" }} onPress={() => { setView("build"); scrollRef.current?.scrollTo({ y: 0, animated: true }); if (view !== "build") void refreshPreview(list); }} style={[styles.segment, view === "build" && styles.selectedSegment]}><Text style={view === "build" ? styles.selectedSegmentText : styles.segmentText}>Build list</Text></Pressable>
        </View> : null}
        {list && view === "build" ? <View style={styles.detail}>
          {justImportedWeek ? <View style={styles.handoffCard}>
            <Text style={styles.handoffTitle}>Meal plan added to {list.name}</Text>
            <Text style={styles.muted}>{uncheckedItems.length === 0 ? "Everything for these meals is covered. There are no items to buy." : `${uncheckedItems.length} ${uncheckedItems.length === 1 ? "item" : "items"} to buy. Your list is saved and ready to shop.`}</Text>
            {uncheckedItems.length > 0 ? <Pressable accessibilityRole="button" onPress={() => { setView("shop"); scrollRef.current?.scrollTo({ y: 0, animated: true }); }} style={styles.handoffAction}>
              <Text style={styles.actionText}>Start shopping</Text>
            </Pressable> : null}
          </View> : null}
          <Text style={styles.heading}>Add to this list</Text>
          {sourcesLoading ? <ActivityIndicator accessibilityLabel="Loading recipe and pantry choices" color="#35644f" /> : null}
          {sourcesError ? <Text accessibilityRole="alert" style={styles.error}>{sourcesError}</Text> : null}
          {sourcesError ? <Pressable accessibilityRole="button" disabled={busy || sourcesLoading} onPress={refreshSources} style={styles.secondary}>
            <Text style={styles.secondaryText}>Retry sources</Text>
          </Pressable> : null}
          <Text style={styles.sourceHeading}>Add from</Text>
          <View style={styles.sourceChoices}>
            {([
              { key: "plan", title: "Meal Plan" },
              { key: "recipes", title: "Recipes" },
              { key: "manual", title: "Manual Item" },
            ] as const).map((choice) => (
              <Pressable key={choice.key} accessibilityRole="button" disabled={busy || conflict}
                onPress={() => { setError(null); setBuildSection(choice.key); }}
                style={({ pressed }) => [styles.sourceButton, pressed && styles.sourceButtonPressed, (busy || conflict) && styles.disabled]}>
                <Text numberOfLines={2} style={styles.sourceButtonText}>{choice.title}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.buildListSummary}>
            <View style={styles.buildSummaryHeading}>
              <Text style={styles.buildSummaryTitle}>Items in this list</Text>
              <View style={styles.buildSummaryRule} />
              <Text style={styles.buildSummaryCount}>{activeItems.length} {activeItems.length === 1 ? "item" : "items"}</Text>
            </View>
            <Text style={styles.buildSaveStatus}>{busy ? "Saving…" : error ? "Check the message above" : "Saved automatically"}</Text>
            {activeItems.length === 0 ? <Text style={styles.muted}>Items you add will appear here.</Text> :
              (showAllBuildItems ? buildItems : buildItems.slice(0, 6)).map(renderBuildItem)}
            {activeItems.length > 6 ? <Pressable accessibilityRole="button" onPress={() => setShowAllBuildItems((current) => !current)} style={styles.buildSummaryLink}>
              <Text style={styles.secondaryText}>{showAllBuildItems ? "Show fewer items" : `Show all ${activeItems.length} items`}</Text>
            </Pressable> : null}
            {activeItems.length > 0 ? <Pressable accessibilityRole="button" onPress={() => { setView("shop"); scrollRef.current?.scrollTo({ y: 0, animated: true }); }}
              style={styles.buildSummaryLink}>
              <Text style={styles.secondaryText}>View all in Shop →</Text>
            </Pressable> : null}
          </View>
          <Pressable accessibilityRole="button"
            accessibilityState={{ expanded: showIdeas }} onPress={() => setShowIdeas((current) => !current)} style={styles.ideasToggle}>
            <Text style={styles.secondaryText}>Recipe Ideas{availableRecommendations.length > 0 ? ` (${availableRecommendations.length})` : ""}</Text>
            <Text style={[styles.sourceChoiceArrow, showIdeas && styles.expandedChevron]}>›</Text>
          </Pressable>
          {showIdeas ? <View style={closeRecommendations.length > 0 || showAllRecommendations ? styles.recommendationsCard : styles.recommendationsSummary}>
            <Text style={styles.recommendationsTitle}>{showAllRecommendations ? "More recipe ideas" : "Good pantry matches"}</Text>
            <Text style={styles.muted}>{previewLoading ? "Looking for recipes that fit your list…" : closeRecommendations.length > 0
              ? "At least half the ingredients are already in your pantry or on this list."
              : "No close matches yet. Add a meal plan or recipe above to build your list."}</Text>
            {previewLoading ? <ActivityIndicator accessibilityLabel="Loading recommended recipes" color="#35644f" /> : null}
            {previewError ? <Text accessibilityRole="alert" style={styles.error}>{previewError}</Text> : null}
            {!previewLoading && !previewError ? visibleRecommendations.map((item) =>
              <View key={item.recipeId} style={styles.recommendationRow}>
                {recipesById.get(item.recipeId) ? <RecipeCover recipe={recipesById.get(item.recipeId)!} token={session.token} /> : null}
                <View style={styles.flex}>
                  <Text style={styles.recipeCardName}>{item.name}</Text>
                  <Text style={styles.muted}>{item.pantryCoveredNames.length + item.groceryOverlapNames.length} of {item.total} ingredients covered · {item.missingNames.length} missing</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Add ${item.name} to grocery list`}
                  disabled={busy || conflict || list.recipes.length >= 200} onPress={() => addRecipe(item.recipeId)} style={styles.symbolButton}>
                  {pendingSourceKey === `recipe:${item.recipeId}` ? <LoadingEllipsis /> : <Text style={styles.plusText}>+</Text>}
                </Pressable>
              </View>) : null}
            {!previewLoading && !previewError && (showAllRecommendations || availableRecommendations.length > visibleRecommendations.length) ? <Pressable accessibilityRole="button"
              onPress={() => setShowAllRecommendations((current) => !current)} style={styles.recommendationsMore}>
              <Text style={styles.secondaryText}>{showAllRecommendations ? "Show close matches" : `Browse ${availableRecommendations.length} recipe ideas`}</Text>
            </Pressable> : null}
          </View> : null}
        </View> : null}
        {list && view === "shop" ? <View style={styles.detail}>
          <View style={styles.shopHeading}>
            <Text style={styles.heading}>Items to buy</Text>
            <Text style={styles.muted}>{uncheckedItems.length} remaining</Text>
          </View>
          {activeItems.length > 0 ? <View style={styles.progressCard}>
            <Text style={styles.progressLabel}>{checkedItems.length} of {activeItems.length} purchased</Text>
            <View accessibilityLabel={`Shopping progress ${purchasedPercent} percent`} style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${purchasedPercent}%` }]} />
            </View>
          </View> : null}
          {checksOffline && pendingChecks.size > 0 ? <Text accessibilityRole="alert" style={styles.error}>You seem to be offline. Keep shopping: your ticks will save when you reconnect.</Text> : null}
          {pantryItemsError ? <Text style={styles.muted}>Pantry amounts are unavailable right now.</Text> : null}
          {activeItems.length > 0 ? <Text style={styles.muted}>Tap an item to edit · swipe left to remove</Text> : null}
          {activeItems.length === 0 ? <View style={styles.emptyCard}>
            <Text style={styles.itemName}>Your list is empty</Text>
            <Text style={styles.muted}>Choose how to make your shopping list.</Text>
            <Pressable accessibilityRole="button" onPress={() => setBuildSection("plan")} style={styles.emptyPrimary}>
              <Text style={styles.actionText}>Use meal plan</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setBuildSection("recipes")} style={styles.emptySecondary}>
              <Text style={styles.secondaryText}>Add recipes</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setShowAddItem(true)} style={styles.emptySecondary}>
              <Text style={styles.secondaryText}>Add an item</Text>
            </Pressable>
          </View> : null}
          {activeItems.length > 0 && uncheckedItems.length === 0 ? <Text style={styles.completion}>All items checked. Shopping is done!</Text> : null}
          {uncheckedItems.map(renderShopItem)}
          {checkedItems.length > 0 ? <Text style={styles.checkedHeading}>In your cart · {checkedItems.length}</Text> : null}
          {checkedItems.map(renderShopItem)}
          {listComplete && transferEligible.length > 0 ? <Pressable accessibilityRole="button" disabled={busy || conflict}
            onPress={() => { void openTransferReview(); }} style={[styles.action, (busy || conflict) && styles.disabled]}>
            <Text style={styles.actionText}>Add purchased to pantry · {transferEligible.length}</Text>
          </Pressable> : null}
          {checkedItems.some((item) => item.transferred) ? <Text style={styles.muted}>Items already added to pantry can be purchased again after you start a new shopping trip.</Text> : null}
          {listComplete ? <Pressable accessibilityRole="button" disabled={busy || conflict}
            onPress={startNewShoppingTrip} style={[styles.secondary, (busy || conflict) && styles.disabled]}>
            <Text style={styles.secondaryText}>Start new shopping trip</Text>
          </Pressable> : null}
        </View> : null}
      </ScrollView>
      {pendingUndo && list?.id === pendingUndo.listId ? <View style={styles.undoBar}>
        <Text accessibilityRole="alert" style={styles.undoMessage} numberOfLines={2}>
          {pendingUndo.entries.length === 1 ? `${pendingUndo.entries[0].item.name} removed` : `${pendingUndo.entries.length} items removed`}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={pendingUndo.entries.length === 1
          ? `Undo removal of ${pendingUndo.entries[0].item.name}` : `Undo removal of ${pendingUndo.entries.length} items`}
          disabled={busy || conflict} onPress={() => void undoDelete()} style={styles.undoAction}>
          {undoSaving ? <ActivityIndicator color="#35644f" /> : <Text style={styles.undoActionText}>Undo</Text>}
        </Pressable>
      </View> : null}
      <Modal visible={buildSection !== null && list !== null} animationType="slide" presentationStyle="fullScreen"
        onRequestClose={() => { if (!busy && !planLoading) setBuildSection(null); }}>
        <SafeAreaView style={styles.buildPage}>
          <ScrollView contentContainerStyle={styles.buildPageContent} keyboardShouldPersistTaps="handled">
            <Pressable accessibilityRole="button" accessibilityLabel="Close build list page" disabled={busy || planLoading}
              onPress={() => setBuildSection(null)} style={styles.pageBack}>
              <Text style={styles.pageBackText}>Done</Text>
            </Pressable>
            <Text style={styles.pageTitle}>{buildSection === "plan" ? "Add meal plan" : buildSection === "recipes" ? "Add recipes" : "Add manual item"}</Text>
            <Text style={styles.pageHint}>{buildSection === "plan" ? "Review the selected week, then add its meals to this grocery list."
              : buildSection === "recipes" ? "Choose recipes and adjust how many full recipe batches to add."
              : "Add an item with your own quantity and unit."}</Text>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {sourcesError && buildSection === "recipes" ? <Text accessibilityRole="alert" style={styles.error}>{sourcesError}</Text> : null}
            {sourcesError && buildSection === "recipes" ? <Pressable accessibilityRole="button" disabled={sourcesLoading} onPress={refreshSources} style={styles.secondary}>
              <Text style={styles.secondaryText}>Retry recipes</Text>
            </Pressable> : null}
            {buildSection === "manual" ? <View style={styles.manualPageForm}>
              <Text style={styles.pageLabel}>Item name</Text>
              <TextInput accessibilityLabel="New item name" editable={!busy} maxLength={200} onChangeText={setNewItemName}
                placeholder="e.g. Milk" style={styles.input} value={newItemName} />
              <View style={styles.row}>
                <View style={styles.flex}><Text style={styles.pageLabel}>Quantity (optional)</Text>
                  <TextInput accessibilityLabel="New item quantity" editable={!busy} maxLength={100} onChangeText={setNewItemQuantity}
                    placeholder="e.g. 2" style={styles.input} value={newItemQuantity} /></View>
                <View style={styles.flex}><Text style={styles.pageLabel}>Unit (optional)</Text>
                  <TextInput accessibilityLabel="New item unit" editable={!busy} maxLength={100} onChangeText={setNewItemUnit}
                    placeholder="e.g. cartons" style={styles.input} value={newItemUnit} /></View>
              </View>
              <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={addItem} style={styles.modalAction}>
                <Text style={styles.actionText}>{busy ? "Saving…" : "Add item"}</Text>
              </Pressable>
            </View> : null}
          {list && buildSection !== "manual" ? <View style={styles.buildPageBody}>
          {buildSection === "plan" ? <>
          <Text style={styles.panelTitle}>Choose a week</Text>
          <View style={styles.weekPicker}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous week" disabled={busy || planLoading} onPress={() => setWeekStart((current) => shiftCalendarDate(current, -7))} style={styles.weekArrow}>
              <Text style={styles.weekArrowText}>‹</Text>
            </Pressable>
            <Text style={styles.weekName}>Week of {formatDayLabel(weekStart, 0).replace(/^\w+, /, "")}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={busy || planLoading} onPress={() => setWeekStart((current) => shiftCalendarDate(current, 7))} style={styles.weekArrow}>
              <Text style={styles.weekArrowText}>›</Text>
            </Pressable>
          </View>
          {weekPreviewLoading ? <ActivityIndicator accessibilityLabel="Loading meals for this week" color="#35644f" /> : null}
          {weekPreviewError ? <Text accessibilityRole="alert" style={styles.error}>{weekPreviewError}</Text> : null}
          {!weekPreviewLoading && !weekPreviewError && !weekPreview?.meals.length ? <Text style={styles.muted}>No meals planned for this week.</Text> : null}
          {!weekPreviewLoading && weekPreview ? <View style={styles.weekMeals}>
            {Array.from({ length: 7 }, (_, dayOffset) => dayOffset).filter((dayOffset) => weekPreview.meals.some((meal) => meal.dayOffset === dayOffset)).map((dayOffset) => (
              <View key={dayOffset} style={styles.weekDay}>
                <Text style={styles.weekDayTitle}>{formatDayLabel(weekStart, dayOffset)}</Text>
                {weekPreview.meals.filter((meal) => meal.dayOffset === dayOffset).map((meal) => {
                  const recipe = recipesById.get(meal.recipeId);
                  return <View key={meal.id} style={styles.weekMealCard}>
                    {recipe ? <RecipeCover recipe={recipe} token={session.token} /> : null}
                    <View style={styles.flex}>
                      <Text style={styles.recipeCardName}>{recipe?.name ?? "Recipe unavailable"}</Text>
                      {meal.mealSlot ? <Text style={styles.muted}>{meal.mealSlot[0].toUpperCase() + meal.mealSlot.slice(1)}</Text> : null}
                      {meal.plannedServings && recipe?.servings ? <Text style={styles.muted}>{meal.plannedServings} planned servings from a {recipe.servings}-serving recipe</Text> :
                        <Text style={styles.muted}>One full recipe batch</Text>}
                    </View>
                  </View>;
                })}
              </View>
            ))}
          </View> : null}
          <Pressable accessibilityRole="button" disabled={busy || conflict || planLoading || sourcesLoading || !weekPreview?.meals.length} onPress={() => void importWeek()} style={[styles.fullAction, (!weekPreview?.meals.length || planLoading) && styles.disabled]}>
            {planLoading || pendingSourceKey === "plan" ? <LoadingEllipsis light /> : <Text style={styles.actionText}>Add planned meals</Text>}
          </Pressable>
          {list.importedWeeklyPlanId ? <View style={styles.row}>
            <Text style={[styles.muted, styles.flex]}>{plannedRecipeCount} planned {plannedRecipeCount === 1 ? "meal" : "meals"} in this list</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Remove meal plan" disabled={busy || conflict}
              onPress={removeImportedWeek} style={styles.removePlanButton}>{pendingSourceKey === "plan" ? <LoadingEllipsis /> : <Text style={styles.removeText}>Remove</Text>}</Pressable>
          </View> : null}
          </> : null}
          {buildSection === "recipes" ? <>
          <TextInput accessibilityLabel="Search recipes to add" editable={!sourcesLoading} onChangeText={setRecipeQuery}
            placeholder="Search recipes to add" style={styles.searchInput} value={recipeQuery} />
          {!sourcesLoading && !sourcesError && visibleRecipes.length === 0 ? <Text style={styles.muted}>No recipes match.</Text> : null}
          {!sourcesLoading && !sourcesError ? visibleRecipes.map((recipe) => {
            const count = list.recipes.filter((entry) => entry.recipeId === recipe.id).length;
            const manualCount = list.recipes.filter((entry) => entry.recipeId === recipe.id && entry.source === "MANUAL").length;
            return <View key={recipe.id} style={styles.recipeResult}>
            <RecipeCover recipe={recipe} token={session.token} />
            <Text style={[styles.recipeResultName, styles.flex]}>{recipe.name}</Text>
            {pendingSourceKey === `recipe:${recipe.id}` ? <View style={styles.portionControls}><LoadingEllipsis /></View> : count === 0 ? <Pressable accessibilityRole="button" accessibilityLabel={`Add ${recipe.name} to grocery list`}
              disabled={busy || conflict || list.recipes.length >= 200} onPress={() => addRecipe(recipe.id)} style={styles.recipeResultAction}>
              <Text style={styles.recipeResultActionText}>Add</Text>
            </Pressable> : <View style={styles.portionControls}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove one recipe batch of ${recipe.name}`} disabled={busy || conflict || manualCount === 0}
                onPress={() => removeRecipe(recipe.id)} style={styles.portionButton}>
                <Text style={[styles.portionMinus, manualCount === 0 && styles.portionDisabled]}>−</Text>
              </Pressable>
              <Text accessibilityLabel={`${count} recipe batches`} style={styles.portionCount}>{count}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add another recipe batch of ${recipe.name}`} disabled={busy || conflict || list.recipes.length >= 200}
                onPress={() => addRecipe(recipe.id)} style={styles.portionButton}>
                <Text style={styles.portionPlus}>+</Text>
              </Pressable>
            </View>}
          </View>;
          }) : null}
          </> : null}
          </View> : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
      {list && view === "shop" ? <View style={styles.bottomBar}>
        <Pressable accessibilityRole="button" disabled={busy || conflict} onPress={() => setShowAddItem(true)} style={[styles.bottomAction, (busy || conflict) && styles.disabled]}>
          <Text style={styles.actionText}>+ Add item</Text>
        </Pressable>
      </View> : null}
      <Modal visible={showCreateList || showRename} animationType="fade" transparent
        onRequestClose={() => { if (!busy) { setShowCreateList(false); setShowRename(false); } }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.nameModalScreen}>
          <View style={styles.nameModalBackdrop}>
            <View accessibilityViewIsModal style={styles.nameDialog}>
              <Text style={styles.nameDialogTitle}>{showRename ? "Rename list" : "Create a list"}</Text>
              <Text style={styles.muted}>{showRename ? "Give this grocery list a new name." : "Name this list for a trip, meal plan, or the week ahead."}</Text>
              <TextInput accessibilityLabel="Grocery list name" autoFocus editable={!busy} maxLength={100}
                onChangeText={(value) => { if (showRename) setRenameName(value); else setNewListName(value); setNameDialogError(null); }}
                placeholder="List name" style={styles.input} value={showRename ? renameName : newListName} />
              {nameDialogError ? <Text accessibilityRole="alert" style={styles.error}>{nameDialogError}</Text> : null}
              <View style={styles.nameDialogActions}>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setShowCreateList(false); setShowRename(false); }} style={styles.textButton}>
                  <Text style={styles.secondaryText}>Cancel</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => { if (showRename) void renameList(); else void createList(); }} style={styles.modalAction}>
                  <Text style={styles.actionText}>{busy ? "Saving…" : showRename ? "Save name" : "Create list"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
      <Modal visible={showTransfer} animationType="slide" presentationStyle="fullScreen"
        onRequestClose={() => { if (!busy) setShowTransfer(false); }}>
        <SafeAreaView style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.heading}>Add purchases to pantry</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => setShowTransfer(false)} style={styles.textButton}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </Pressable>
          </View>
          <Text style={styles.muted}>Review each amount and location. Choose a matching pantry item only when it is the same ingredient, unit, and storage lot.</Text>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            {transferDrafts.map((draft) => {
              const matches = transferTargets.filter((target) => target.quantity &&
                normalizedItemName(target.name) === normalizedItemName(draft.name) &&
                normalizedItemName(target.unit ?? "") === normalizedItemName(draft.unit) &&
                target.location === draft.location && target.expiresOn === (draft.expiresOn.trim() || null));
              return <View key={draft.lineKey} style={styles.transferReviewCard}>
                <Text style={styles.itemName}>{draft.name}</Text>
                <View style={styles.row}>
                  <TextInput accessibilityLabel={`${draft.name} quantity`} editable={!busy} maxLength={100}
                    onChangeText={(quantity) => updateTransferDraft(draft.lineKey, { quantity })}
                    placeholder="Quantity" style={[styles.input, styles.flex]} value={draft.quantity} />
                  <TextInput accessibilityLabel={`${draft.name} unit`} editable={!busy} maxLength={100}
                    onChangeText={(unit) => updateTransferDraft(draft.lineKey, { unit, action: "create", pantryItemId: null })}
                    placeholder="Unit (optional)" style={[styles.input, styles.flex]} value={draft.unit} />
                </View>
                <Text style={styles.label}>Location</Text>
                <View style={styles.transferChoices}>{[null, ...pantryLocations].map((option) =>
                  <Pressable key={option ?? "none"} accessibilityRole="button" accessibilityState={{ selected: draft.location === option }}
                    disabled={busy} onPress={() => updateTransferDraft(draft.lineKey, { location: option, action: "create", pantryItemId: null })}
                    style={[styles.transferChoice, draft.location === option && styles.transferChoiceSelected]}>
                    <Text style={styles.secondaryText}>{option ?? "Not set"}</Text>
                  </Pressable>)}</View>
                <TextInput accessibilityLabel={`${draft.name} expiration date`} editable={!busy} maxLength={10}
                  onChangeText={(expiresOn) => updateTransferDraft(draft.lineKey, { expiresOn, action: "create", pantryItemId: null })}
                  placeholder="Expiration YYYY-MM-DD (optional)" style={styles.input} value={draft.expiresOn} />
                <Text style={styles.label}>Add as</Text>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: draft.action === "create" }} disabled={busy}
                  onPress={() => updateTransferDraft(draft.lineKey, { action: "create", pantryItemId: null })}
                  style={[styles.transferChoice, draft.action === "create" && styles.transferChoiceSelected]}>
                  <Text style={styles.secondaryText}>New pantry item</Text>
                </Pressable>
                {matches.map((target) => <Pressable key={target.id} accessibilityRole="button"
                  accessibilityState={{ selected: draft.action === "merge" && draft.pantryItemId === target.id }} disabled={busy}
                  onPress={() => updateTransferDraft(draft.lineKey, { action: "merge", pantryItemId: target.id })}
                  style={[styles.transferChoice, draft.pantryItemId === target.id && styles.transferChoiceSelected]}>
                  <Text style={styles.secondaryText}>Add to {target.name} · {target.quantity ?? "?"} {target.unit ?? ""}</Text>
                </Pressable>)}
              </View>;
            })}
          </ScrollView>
          {transferError ? <Text accessibilityRole="alert" style={styles.error}>{transferError}</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || transferDrafts.length === 0}
            onPress={() => { void confirmTransfer(); }} style={[styles.modalAction, busy && styles.disabled]}>
            <Text style={styles.actionText}>{busy ? "Adding…" : `Confirm ${transferDrafts.length} ${transferDrafts.length === 1 ? "item" : "items"}`}</Text>
          </Pressable>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 12, padding: 20, paddingBottom: 40 },
  heading: { color: "#244c38", fontFamily: serifFont, fontSize: 22, fontWeight: "700", marginTop: 8 },
  label: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  listHeader: { alignItems: "center", flexDirection: "row", gap: 10 },
  listPicker: { flex: 1, minHeight: 58, justifyContent: "center" },
  listPickerLabel: { color: "#526354", fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  listPickerNameRow: { alignItems: "center", flexDirection: "row", gap: 4 },
  listPickerName: { color: "#244c38", flexShrink: 1, fontFamily: serifFont, fontSize: 22, fontWeight: "700" },
  optionsButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  panel: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 10, padding: 14 },
  panelTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 18, fontWeight: "700" },
  textButton: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  segmented: { backgroundColor: "#e8eee7", borderRadius: 10, flexDirection: "row", padding: 4 },
  segment: { alignItems: "center", borderRadius: 8, flex: 1, justifyContent: "center", minHeight: 42 },
  selectedSegment: { backgroundColor: "#ffffff" },
  segmentText: { color: "#526354", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  selectedSegmentText: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  sourceHeading: { color: "#526354", fontFamily: sansFont, fontSize: 13, fontWeight: "700", letterSpacing: 0.5, marginTop: 4 },
  sourceChoices: { flexDirection: "row", gap: 8 },
  sourceButton: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 10, borderWidth: 1, flex: 1, justifyContent: "center", minHeight: 50, minWidth: 0, paddingHorizontal: 5, paddingVertical: 6 },
  sourceButtonPressed: { backgroundColor: "#edf3e9", borderColor: "#35644f" },
  sourceButtonText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700", lineHeight: 18, textAlign: "center" },
  buildListSummary: { gap: 10, marginTop: 14 },
  buildSummaryHeading: { alignItems: "center", flexDirection: "row", gap: 8 },
  buildSummaryTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 21, fontWeight: "700" },
  buildSummaryRule: { backgroundColor: "#dce3d9", flex: 1, height: 1 },
  buildSummaryCount: { color: "#526354", fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  buildSaveStatus: { color: "#526354", fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  buildSummaryLink: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  sourceChoiceArrow: { color: "#35644f", fontFamily: sansFont, fontSize: 27, lineHeight: 31, textAlign: "center", width: 28 },
  expandedChevron: { transform: [{ rotate: "90deg" }] },
  buildPage: { backgroundColor: "#f7f6f1", flex: 1 },
  buildPageContent: { gap: 12, padding: 20, paddingBottom: 40 },
  pageBack: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  pageBackText: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  pageTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 32, fontWeight: "700" },
  pageHint: { color: "#526354", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  pageLabel: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  manualPageForm: { gap: 12, marginTop: 16 },
  buildPageBody: { gap: 12, marginTop: 16 },
  weekPicker: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 8 },
  weekArrow: { alignItems: "center", borderColor: "#d8e4d9", borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 44, minWidth: 44 },
  weekArrowText: { color: "#35644f", fontFamily: sansFont, fontSize: 28, lineHeight: 32 },
  weekName: { color: "#244c38", flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "700", textAlign: "center" },
  weekMeals: { gap: 12 },
  weekDay: { gap: 8 },
  weekDayTitle: { color: "#465a4d", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  weekMealCard: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 12, padding: 12 },
  fullAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 46, paddingHorizontal: 14 },
  removePlanButton: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 6 },
  ideasToggle: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 4 },
  recommendationsCard: { backgroundColor: "#edf3e9", borderColor: "#c7d9c7", borderRadius: 14, borderWidth: 1, gap: 10, padding: 16 },
  recommendationsSummary: { backgroundColor: "#edf3e9", borderColor: "#c7d9c7", borderRadius: 12, borderWidth: 1, gap: 5, padding: 12 },
  recommendationsTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 21, fontWeight: "700" },
  targetRecipe: { alignItems: "center", backgroundColor: "#edf3e9", borderRadius: 10, flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 12 },
  targetRecipeAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  recommendationRow: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 12, padding: 12 },
  recommendationsMore: { alignItems: "center", alignSelf: "flex-start", justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  symbolButton: { alignItems: "center", backgroundColor: "#f7f9f6", borderColor: "#d8e4d9", borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 44, minWidth: 44 },
  plusText: { color: "#35644f", fontFamily: sansFont, fontSize: 27, lineHeight: 31 },
  minusText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 27, lineHeight: 31 },
  shopHeading: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  progressCard: { backgroundColor: "#edf3e9", borderRadius: 12, gap: 7, padding: 12 },
  progressLabel: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  progressTrack: { backgroundColor: "#d5e2d3", borderRadius: 5, height: 8, overflow: "hidden" },
  progressFill: { backgroundColor: "#35644f", height: 8 },
  emptyCard: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 5, padding: 18 },
  emptyPrimary: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 48, marginTop: 12, paddingHorizontal: 12 },
  emptySecondary: { alignItems: "center", borderColor: "#35644f", borderRadius: 10, borderWidth: 1, justifyContent: "center", minHeight: 44, marginTop: 5, paddingHorizontal: 12 },
  handoffCard: { backgroundColor: "#edf3e9", borderColor: "#c7d9c7", borderRadius: 12, borderWidth: 1, gap: 8, padding: 16 },
  handoffTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  handoffAction: { alignItems: "center", alignSelf: "flex-start", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  checkedHeading: { color: "#526354", fontFamily: sansFont, fontSize: 14, fontWeight: "700", marginTop: 12 },
  transferItemWrap: { gap: 3 },
  transferredLabel: { color: "#35644f", fontFamily: sansFont, fontSize: 13, fontWeight: "600", marginLeft: 12 },
  transferReviewCard: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, gap: 9, padding: 12 },
  transferChoices: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  transferChoice: { alignSelf: "flex-start", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, minHeight: 42, justifyContent: "center", paddingHorizontal: 10 },
  transferChoiceSelected: { backgroundColor: "#edf3e9", borderColor: "#35644f" },
  completion: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  undoBar: { alignItems: "center", backgroundColor: "#244c38", flexDirection: "row", gap: 12, justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 8 },
  undoMessage: { color: "#ffffff", flex: 1, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  undoAction: { alignItems: "center", backgroundColor: "#ffffff", borderRadius: 9, justifyContent: "center", minHeight: 44, minWidth: 70, paddingHorizontal: 12 },
  undoActionText: { color: "#244c38", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  bottomBar: { backgroundColor: "#f7f6f1", borderTopColor: "#d8e4d9", borderTopWidth: 1, paddingHorizontal: 20, paddingVertical: 10 },
  bottomAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 50 },
  disabled: { opacity: 0.5 },
  nameModalScreen: { flex: 1 },
  nameModalBackdrop: { alignItems: "center", backgroundColor: "rgba(25, 39, 30, 0.45)", flex: 1, justifyContent: "center", padding: 20 },
  nameDialog: { backgroundColor: "#ffffff", borderRadius: 16, gap: 12, maxWidth: 460, padding: 20, width: "100%" },
  nameDialogTitle: { color: "#244c38", fontFamily: serifFont, fontSize: 24, fontWeight: "700" },
  nameDialogActions: { alignItems: "center", flexDirection: "row", gap: 14, justifyContent: "flex-end" },
  modalScreen: { backgroundColor: "#f7f6f1", flex: 1, gap: 18, padding: 20 },
  modalHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  modalContent: { gap: 12 },
  modalAction: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 48, paddingHorizontal: 14 },
  row: { alignItems: "center", flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  input: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 46, paddingHorizontal: 12 },
  searchInput: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 46, paddingHorizontal: 12 },
  action: { alignItems: "center", alignSelf: "flex-start", backgroundColor: "#35644f", borderRadius: 9, justifyContent: "center", minHeight: 46, paddingHorizontal: 14 },
  actionText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  secondary: { alignItems: "center", alignSelf: "flex-start", borderColor: "#35644f", borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  secondaryText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  muted: { color: "#526354", fontFamily: sansFont, fontSize: 14 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  listRow: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 10, borderWidth: 1, gap: 3, padding: 12 },
  listName: { color: "#244c38", fontFamily: sansFont, fontSize: 17, fontWeight: "600" },
  detail: { gap: 10, marginTop: 12 },
  itemRow: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  recipeResult: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 12, minHeight: 96, padding: 12 },
  recipeResultAction: { alignItems: "center", backgroundColor: "#edf3e9", borderRadius: 9, justifyContent: "center", minHeight: 44, minWidth: 58, paddingHorizontal: 8 },
  recipeResultActionText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  recipeCardName: { color: "#244c38", fontFamily: serifFont, fontSize: 19, fontWeight: "700" },
  recipeResultName: { color: "#244c38", fontFamily: serifFont, fontSize: 17, fontWeight: "700" },
  loadingEllipsis: { color: "#35644f", fontFamily: sansFont, fontSize: 19, fontWeight: "700", letterSpacing: 2, textAlign: "center" },
  loadingEllipsisLight: { color: "#ffffff" },
  portionControls: { alignItems: "center", flexDirection: "row" },
  portionButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 32 },
  portionMinus: { color: "#a12f2f", fontFamily: sansFont, fontSize: 25, fontWeight: "600" },
  portionPlus: { color: "#35644f", fontFamily: sansFont, fontSize: 25, fontWeight: "600" },
  portionDisabled: { opacity: 0.35 },
  portionCount: { color: "#244c38", fontFamily: sansFont, fontSize: 16, fontWeight: "700", minWidth: 20, textAlign: "center" },
  itemName: { color: "#263d2d", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  form: { backgroundColor: "#edf1e9", borderRadius: 10, gap: 8, padding: 12 },
  removeText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, fontWeight: "600", paddingVertical: 6 },
});
