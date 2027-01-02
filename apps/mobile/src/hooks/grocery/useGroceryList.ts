import { createCheckSync, type CheckSyncResult } from "@pantry/shared/check-sync";
import {
  isGroceryItemCheck, isGroceryListResponse, isGroceryListsResponse, isOutdatedGroceryItem, MAX_GROCERY_ITEMS, MAX_GROCERY_RECIPES,
  type GroceryItem, type GroceryList, type GroceryListSummary, type GroceryPreview, type GroceryRecipe, type GrocerySnapshot,
} from "@pantry/shared/grocery";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError, deleteNoContent, getJson, patchJson, peekJson, postJson, putJson } from "@/api/client";
import { classifyCheckError, getActiveGroceryListId, listPath, LISTS_PATH, previewList, setActiveGroceryListId } from "@/grocery/api";

const NO_PENDING_CHECKS: ReadonlyMap<string, boolean> = new Map();
const OFFLINE_RETRY_MS = 5000;

export type SourceChange = {
  /** Identifies the control that started this change, so it can show progress. */
  key: string;
  /** Completes "Unable to …" if saving fails. */
  label: string;
  /** Returns the sources the list should have. */
  apply: (list: GroceryList) => { recipes: GroceryRecipe[]; importedWeeklyPlanId: string | null };
};

const messageOf = (caught: unknown, fallback: string) => caught instanceof Error ? caught.message : fallback;

function pickList(lists: GroceryListSummary[], preferredId?: string) {
  return lists.find((entry) => entry.id === preferredId) ??
    lists.find((entry) => entry.id === getActiveGroceryListId()) ?? lists[0];
}

/** The open grocery list: loading, switching, ticking items, and saving changes one at a time. */
export function useGroceryList({ token, initialListId, onUnauthorized }: {
  token: string;
  initialListId?: string;
  onUnauthorized: () => void;
}) {
  const [cached] = useState(() => {
    const lists = peekJson(LISTS_PATH, isGroceryListsResponse, token)?.lists ?? null;
    const summary = pickList(lists ?? [], initialListId);
    return { lists, list: summary ? peekJson(listPath(summary.id), isGroceryListResponse, token)?.list ?? null : null };
  });
  const [lists, setLists] = useState<GroceryListSummary[]>(cached.lists ?? []);
  const [savedList, setSavedList] = useState(cached.list);
  const [loadingLists, setLoadingLists] = useState(!cached.lists);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [preview, setPreview] = useState<GroceryPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pendingChecks, setPendingChecks] = useState(NO_PENDING_CHECKS);
  const [checksOffline, setChecksOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingSourceKey, setPendingSourceKey] = useState<string | null>(null);
  const [recentlyAddedKeys, setRecentlyAddedKeys] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const [combinedListId, setCombinedListId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const previewRequest = useRef(0);
  const currentListRef = useRef(cached.list);

  // Show ticks at once, before the server confirms them.
  const list = useMemo(() => savedList && pendingChecks.size > 0 ? {
    ...savedList,
    items: savedList.items.map((item) => ({ ...item, checked: pendingChecks.get(item.lineKey) ?? item.checked })),
  } : savedList, [pendingChecks, savedList]);

  const setList = useCallback((next: GroceryList | null) => {
    const current = currentListRef.current;
    // A slow response must not bring back a version from before a newer save.
    if (next && current && next.id === current.id && next.revision < current.revision) return;
    currentListRef.current = next;
    setSavedList(next);
    if (!next) return;
    setActiveGroceryListId(next.id);
    setLists((entries) => entries.map((entry) => entry.id === next.id
      ? { ...entry, name: next.name, itemCount: next.items.length, updatedAt: next.updatedAt } : entry));
  }, []);

  const refreshPreview = useCallback(async (current: GroceryList) => {
    const request = ++previewRequest.current;
    setPreviewLoading(true);
    try {
      const result = await previewList(current, token);
      if (request !== previewRequest.current) return;
      setPreview(result);
      setPreviewError(null);
    } catch (caught) {
      if (request !== previewRequest.current) return;
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setPreviewError(messageOf(caught, "Unable to load calculated suggestions."));
    } finally {
      if (request === previewRequest.current) setPreviewLoading(false);
    }
  }, [onUnauthorized, token]);

  // These callbacks read the list ref only while saving, never during render.
  const checkSync = useMemo(() => createCheckSync({
    saveCheck: async (lineKey, checked) => {
      const current = currentListRef.current;
      if (!current) throw new Error("This grocery list is no longer open.");
      // No revision: the server applies the tick on top of other shoppers' ticks.
      const result = await patchJson(`${listPath(current.id)}/items/${encodeURIComponent(lineKey)}`,
        { checked }, isGroceryItemCheck, token);
      const latest = currentListRef.current;
      if (latest?.id !== current.id) return;
      if (result.list && result.revision !== latest.revision + 1) {
        setList(result.list);
        void refreshPreview(result.list);
        return;
      }
      setList({
        ...latest,
        revision: result.revision,
        items: latest.items.map((item) => item.lineKey === lineKey ? { ...item, checked } : item),
      });
    },
    reloadList: async () => {
      const current = currentListRef.current;
      if (!current) return;
      const { list: latest } = await getJson(listPath(current.id), isGroceryListResponse, token, true);
      setList(latest);
      void refreshPreview(latest);
    },
    classifyError: classifyCheckError,
    onPendingChange: setPendingChecks,
  }), [refreshPreview, setList, token]);

  // Coming back to the screen can follow changes to recipes, the plan, or the pantry.
  useFocusEffect(useCallback(() => {
    const current = currentListRef.current;
    if (!current || busyRef.current) return;
    let active = true;
    getJson(listPath(current.id), isGroceryListResponse, token).then(({ list: latest }) => {
      if (!active || busyRef.current) return;
      setList(latest);
      void refreshPreview(latest);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) onUnauthorized();
      else setError(messageOf(caught, "Unable to refresh this grocery list."));
    });
    return () => { active = false; };
  }, [onUnauthorized, refreshPreview, setList, token]));

  useEffect(() => {
    let active = true;
    const fail = (caught: unknown, fallback: string) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) onUnauthorized();
      else setError(messageOf(caught, fallback));
    };
    getJson(LISTS_PATH, isGroceryListsResponse, token).then(async (result) => {
      if (!active) return;
      setLists(result.lists);
      setError(null);
      setLoadingLists(false);
      const preferred = pickList(result.lists, initialListId);
      // The focus effect above already refreshes a list that was open from the cache.
      if (!preferred || preferred.id === currentListRef.current?.id) return;
      setLoadingDetail(true);
      try {
        const detail = await getJson(listPath(preferred.id), isGroceryListResponse, token);
        if (!active) return;
        setList(detail.list);
        void refreshPreview(detail.list);
      } catch (caught) {
        fail(caught, "Unable to load your grocery list.");
      } finally {
        if (active) setLoadingDetail(false);
      }
    }, (caught: unknown) => {
      fail(caught, "Unable to load grocery lists.");
      if (active) setLoadingLists(false);
    });
    return () => { active = false; };
  }, [initialListId, onUnauthorized, refreshPreview, setList, token]);

  async function recoverConflict(id: string) {
    setConflict(true);
    setError("This list changed on another device. Loading the latest version…");
    setLoadingDetail(true);
    try {
      const result = await getJson(listPath(id), isGroceryListResponse, token, true);
      setList(result.list);
      setRecentlyAddedKeys([]);
      setError("This list changed on another device. The latest version is shown; please repeat your change.");
      void refreshPreview(result.list);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setList(null);
      setError(messageOf(caught, "Unable to load the latest list. Choose it again from your lists."));
    } finally {
      setConflict(false);
      setLoadingDetail(false);
    }
  }

  function handleError(caught: unknown, fallback: string) {
    const status = caught instanceof ApiError ? caught.status : undefined;
    if (status === 401) { onUnauthorized(); return; }
    if (status === 404) {
      setList(null);
      setRecentlyAddedKeys([]);
      setError("That list no longer exists. Choose another list or create one.");
      return;
    }
    const id = currentListRef.current?.id;
    if (status === 409 && id) { void recoverConflict(id); return; }
    setError(messageOf(caught, fallback));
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

  /** Runs one change at a time. Resolves to whether it was saved. */
  async function runChange(work: () => Promise<boolean>, onError: (caught: unknown) => void): Promise<boolean> {
    if (busyRef.current || conflict) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      return await work();
    } catch (caught) {
      onError(caught);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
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

  /** Save the list again with one row per ingredient. Ticks, edits, and removals carry over. */
  function combineRows(current: GroceryList): Promise<boolean> {
    return runChange(async () => {
      const next = await previewList(current, token);
      const latest = currentListRef.current;
      if (latest?.id !== current.id || latest.revision !== current.revision) return false;
      await saveSnapshot(current, next.snapshot);
      setRecentlyAddedKeys([]);
      setPreview(next);
      return true;
    }, (caught) => {
      // The old rows still work, so other failures wait for the next change to the list.
      if (caught instanceof ApiError && (caught.status === 401 || caught.status === 409)) handleError(caught, "Unable to update this list.");
    });
  }

  // Lists saved before each ingredient had one row are combined once. Items already moved to the
  // pantry must keep their rows, so those lists wait for the next trip.
  const canCombine = Boolean(savedList && preview) && !busy && !conflict && !loadingDetail && !previewLoading &&
    pendingChecks.size === 0 && combinedListId !== savedList?.id;
  useEffect(() => {
    if (!savedList || !canCombine || !savedList.items.some(isOutdatedGroceryItem) ||
      savedList.items.some((item) => item.transferred)) return;
    const timer = setTimeout(() => {
      setCombinedListId(savedList.id);
      void combineRows(savedList);
    }, 0);
    return () => clearTimeout(timer);
  });

  function showList(next: GroceryList) {
    setList(next);
    setPreview(null);
    setPreviewError(null);
    setRecentlyAddedKeys([]);
    setConflict(false);
    setError(null);
    void refreshPreview(next);
  }

  async function openList(id: string): Promise<boolean> {
    if (busyRef.current || loadingDetail) return false;
    if (pendingChecks.size > 0 && !await settleChecks()) return false;
    previewRequest.current += 1;
    setLoadingDetail(true);
    setList(null);
    setError(null);
    try {
      showList((await getJson(listPath(id), isGroceryListResponse, token)).list);
      return true;
    } catch (caught) {
      handleError(caught, "Unable to load this list.");
      return false;
    } finally { setLoadingDetail(false); }
  }

  /** Shows the saved list again after something else changed it, such as a scanned receipt. */
  async function reloadList(): Promise<void> {
    const current = currentListRef.current;
    if (!current) return;
    try {
      const { list: latest } = await getJson(listPath(current.id), isGroceryListResponse, token, true);
      setList(latest);
      void refreshPreview(latest);
    } catch (caught) {
      handleError(caught, "Unable to refresh this grocery list.");
    }
  }

  /** Creates and opens a list. `showError` receives problems the name dialog should show. */
  function createList(name: string, showError: (message: string) => void): Promise<boolean> {
    return runChange(async () => {
      if (currentListRef.current && !await settleChecks(showError)) return false;
      const { list: created } = await postJson(LISTS_PATH, { name }, isGroceryListResponse, token);
      setLists((current) => [{ id: created.id, name: created.name, updatedAt: created.updatedAt, itemCount: 0 }, ...current]);
      showList(created);
      return true;
    }, (caught) => {
      if (caught instanceof ApiError && caught.status === 401) onUnauthorized();
      else showError(messageOf(caught, "Unable to create this list."));
    });
  }

  /** Renames the open list. Resolves to whether the name dialog can close. */
  async function renameList(name: string, showError: (message: string) => void): Promise<boolean> {
    let isHandledHere = false;
    const saved = await runChange(async () => {
      const current = await settleChecks(showError);
      if (!current) return false;
      const result = await patchJson(listPath(current.id), { name, expectedRevision: current.revision }, isGroceryListResponse, token);
      setList(result.list);
      setError(null);
      return true;
    }, (caught) => {
      isHandledHere = caught instanceof ApiError && [401, 404, 409].includes(caught.status ?? 0);
      if (isHandledHere) handleError(caught, "Unable to rename this list.");
      else showError(messageOf(caught, "Unable to rename this list."));
    });
    return saved || isHandledHere;
  }

  /** Deletes the open list, then opens the next one if there is one. */
  async function deleteList(): Promise<void> {
    let nextId: string | undefined;
    const isDeleted = await runChange(async () => {
      // Ticks still waiting would otherwise be saved to whichever list opens next.
      const current = await settleChecks();
      if (!current) return false;
      try {
        await deleteNoContent(listPath(current.id), token);
      } catch (caught) {
        // Another device deleted it first.
        if (!(caught instanceof ApiError && caught.status === 404)) throw caught;
      }
      nextId = lists.find((entry) => entry.id !== current.id)?.id;
      previewRequest.current += 1;
      setLists((entries) => entries.filter((entry) => entry.id !== current.id));
      setList(null);
      setPreview(null);
      setPreviewError(null);
      setRecentlyAddedKeys([]);
      setError(null);
      return true;
    }, (caught) => handleError(caught, "Unable to delete this list."));
    if (isDeleted && nextId) await openList(nextId);
  }

  async function saveSnapshot(current: GroceryList, snapshot: GrocerySnapshot): Promise<GroceryList> {
    const { list: saved } = await putJson(listPath(current.id),
      { ...snapshot, expectedRevision: current.revision }, isGroceryListResponse, token);
    setList(saved);
    const previousKeys = new Set(current.items.map((item) => item.lineKey));
    setRecentlyAddedKeys(saved.items.filter((item) => !previousKeys.has(item.lineKey)).map((item) => item.lineKey));
    return saved;
  }

  function saveItems(items: GroceryItem[]): Promise<boolean> {
    setError(null);
    return runChange(async () => {
      const current = await settleChecks();
      if (!current) return false;
      const latestChecks = new Map(current.items.map((item) => [item.lineKey, item.checked]));
      void refreshPreview(await saveSnapshot(current, {
        importedWeeklyPlanId: current.importedWeeklyPlanId,
        recipes: current.recipes,
        items: items.map((item) => ({ ...item, checked: latestChecks.get(item.lineKey) ?? item.checked })),
      }));
      return true;
    }, (caught) => handleError(caught, "Unable to save this list."));
  }

  /** Changes the recipes on the list. The server recalculates every item. */
  async function changeSources({ key, label, apply }: SourceChange): Promise<boolean> {
    if (busyRef.current) return false;
    setPendingSourceKey(key);
    setError(null);
    const saved = await runChange(async () => {
      const current = await settleChecks();
      if (!current) return false;
      const sources = apply(current);
      if (sources.recipes.length > MAX_GROCERY_RECIPES) {
        setError(`A grocery list can include at most ${MAX_GROCERY_RECIPES} recipe selections.`);
        return false;
      }
      const next = await previewList(current, token, sources);
      if (next.snapshot.items.length > MAX_GROCERY_ITEMS) {
        setError("This selection would create more than 1,000 grocery items.");
        return false;
      }
      await saveSnapshot(current, next.snapshot);
      previewRequest.current += 1;
      setPreview(next);
      setPreviewError(null);
      setPreviewLoading(false);
      return true;
    }, (caught) => {
      if (caught instanceof ApiError && caught.status === 400) {
        setError("A selected recipe, pantry item, or meal plan is unavailable. Choices are updating; try again.");
      } else handleError(caught, `Unable to ${label}.`);
    });
    setPendingSourceKey(null);
    return saved;
  }

  return {
    lists, list, loadingLists, loadingDetail,
    preview, previewLoading, previewError,
    busy, conflict, error, setError,
    /** The source change being saved, if any. */
    pendingSourceKey,
    recentlyAddedKeys,
    isOfflineWithTicks: checksOffline && pendingChecks.size > 0,
    toggleItem, openList, reloadList, createList, renameList, deleteList, saveItems, changeSources,
    refreshPreview: () => { if (currentListRef.current) void refreshPreview(currentListRef.current); },
    // For the undo and transfer hooks, which save through other endpoints.
    runChange, settleChecks, handleError, recoverConflict,
    acceptList: (next: GroceryList) => { setList(next); void refreshPreview(next); },
  };
}

export type GroceryListApi = ReturnType<typeof useGroceryList>;
