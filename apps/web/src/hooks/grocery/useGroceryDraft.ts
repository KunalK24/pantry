"use client";

import { createCheckSync, type CheckFailure } from "@pantry/shared/check-sync";
import {
  MAX_GROCERY_ITEMS, MAX_GROCERY_RECIPES, selectedPantryItemIds,
  type GroceryItem, type GroceryList, type GroceryPreview,
} from "@pantry/shared/grocery";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import { useAutosave } from "@/hooks/useAutosave";
import type { SaveFailure } from "@/lib/autosave";
import { invalidateClientCache } from "@/lib/client-cache";
import { blockedMessage, fetchGroceryList, GroceryRequestError, isAbortError, isConflict, previewGroceryDraft, saveGroceryCheck, saveGroceryDraft } from "@/lib/grocery-api";
import { draftFromPreview, groceryDraftFingerprint, ticksSince, withSavedGroceryCheck, withTicks, type GroceryDraft } from "@/lib/grocery-draft-state";

type Loaded = {
  /** The list as last saved. */
  list: GroceryList;
  draft: GroceryDraft;
  /** The server's latest calculation, for details the saved items do not carry. */
  preview: GroceryPreview;
  /** Fingerprint of the draft when it last matched the saved list. */
  cleanFingerprint: string;
};

export type GroceryBusy = "loading" | "calculating" | "updating" | null;
/** Saving in the background leaves the list usable, so only this hook needs to know about it. */
type Work = GroceryBusy | "autosaving";

const NO_TICKS: ReadonlyMap<string, boolean> = new Map();
const OFFLINE_RETRY_MS = 5000;
const CHANGED_ELSEWHERE = "This grocery list changed elsewhere. Reload it to see the latest items.";

const SAVE_ERRORS: Partial<Record<string, string>> = {
  conflict: "This grocery list changed elsewhere, so your last change was not saved. Reload it to see the latest items.",
  rejected: "Could not save your last change. It’s still here, so you can try again.",
};

class PendingTicksError extends Error {}

function classifySaveError(error: unknown): SaveFailure {
  if (error instanceof PendingTicksError || error instanceof TypeError) {
    return "offline";
  }
  if (isConflict(error)) {
    return "conflict";
  }
  return error instanceof GroceryRequestError && error.status >= 500 ? "offline" : "rejected";
}

const savedDraft = (list: GroceryList): GroceryDraft => ({
  importedWeeklyPlanId: list.importedWeeklyPlanId,
  recipes: list.recipes,
  pantryItemIds: selectedPantryItemIds(list.items),
  items: list.items,
});

const isEmptyDraft = ({ recipes, items }: GroceryDraft) => recipes.length === 0 && items.length === 0;

/** The draft with each item's purchase, which the server needs to know what was already moved to the pantry. */
function withPurchases(items: GroceryItem[], { draft, list }: Loaded): GroceryDraft {
  const purchases = new Map(list.items.map((item) => [item.lineKey, item.purchaseInstanceId]));
  return { ...draft, items: items.map((item) => ({ ...item, purchaseInstanceId: purchases.get(item.lineKey) })) };
}

function calculationError(error: unknown) {
  return error instanceof GroceryRequestError && error.status === 400
    ? error.message.includes("at most")
      ? "A grocery list can have at most 1000 items."
      : "A recipe or pantry item on this list no longer exists. Reload the list to continue."
    : "The list could not be updated. Please try again.";
}

function classifyTickError(error: unknown): CheckFailure {
  if (!(error instanceof GroceryRequestError)) {
    // The browser reports a failed connection as a TypeError.
    return error instanceof TypeError ? "offline" : "rejected";
  }
  if (error.status >= 500) {
    return "offline";
  }
  return error.status === 404 ? "missing" : "rejected";
}

/**
 * One grocery list. The server calculates the items whenever the recipes or pantry picks change.
 * Every change shows at once and saves itself in the background.
 */
export function useGroceryDraft(listId: string, onSaved: (list: GroceryList) => void) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<Work>("loading");
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  // Requests outlive the render that started them, so they read the latest state here.
  const loadedRef = useRef<Loaded | null>(null);
  /** The list as it was before it was cleared, so that can be undone. */
  const [cleared, setCleared] = useState<Pick<Loaded, "draft" | "preview"> | null>(null);
  const [ticks, setTicks] = useState(NO_TICKS);
  const ticksRef = useRef(NO_TICKS);
  const [ticksOffline, setTicksOffline] = useState(false);

  const busyRef = useRef<Work>("loading");
  const waitingRef = useRef<(() => void)[]>([]);

  /** Only one change at a time, even for two clicks in the same moment. */
  function begin(next: Exclude<Work, null>) {
    if (busyRef.current) {
      return false;
    }
    busyRef.current = next;
    setBusy(next);
    return true;
  }

  function finish() {
    busyRef.current = null;
    setBusy(null);
    waitingRef.current.splice(0).forEach((resume) => resume());
  }

  const untilFree = () => new Promise<void>((resolve) => { waitingRef.current.push(resolve); });

  /** Changes wait for a background save instead of being turned away. */
  async function waitForAutosave() {
    while (busyRef.current === "autosaving") {
      await untilFree();
    }
  }

  function commit(next: Loaded) {
    loadedRef.current = next;
    setLoaded(next);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const list = await fetchGroceryList(listId, controller.signal);
      const preview = await previewGroceryDraft(listId, savedDraft(list), controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      const draft = draftFromPreview(preview);
      loadedRef.current = { list, draft, preview, cleanFingerprint: groceryDraftFingerprint(draft) };
      busyRef.current = null;
      setLoaded(loadedRef.current);
      setBusy(null);
    }
    load().catch((cause: unknown) => {
      if (!controller.signal.aborted && !isAbortError(cause)) {
        setLoadFailed(true);
        setBusy(null);
      }
    });
    return () => controller.abort();
  }, [listId]);

  function hasUnsavedChanges() {
    const current = loadedRef.current;
    return current !== null && groceryDraftFingerprint(current.draft) !== current.cleanFingerprint;
  }

  async function saveChanges() {
    while (busyRef.current) {
      await untilFree();
    }
    begin("autosaving");
    try {
      // Ticks and edits both advance the list's revision, so ticks go first.
      if (hasTicksToSave() && !await flushTicks()) {
        throw new PendingTicksError();
      }
      if (loadedRef.current) {
        await saveDraft(loadedRef.current);
      }
      setBlocked(null);
    } catch (cause) {
      setBlocked(blockedMessage(cause));
      throw cause;
    } finally {
      finish();
    }
  }

  const autosave = useAutosave(saveChanges, classifySaveError);

  function saveSoon() {
    // Other pages must not show the list from before this change.
    invalidateClientCache(["/api/grocery-lists", "/api/home"]);
    autosave.markChanged();
  }

  /** Change what the list is built from. The draft stays as it was if this fails. */
  async function changeSources(change: Partial<GroceryDraft>): Promise<boolean> {
    await waitForAutosave();
    const current = loadedRef.current;
    if (!current) {
      return false;
    }
    const next = { ...current.draft, ...change };
    if (next.recipes.length > MAX_GROCERY_RECIPES) {
      setError("A grocery list can have at most 200 recipe selections.");
      return false;
    }
    if (next.items.length > MAX_GROCERY_ITEMS) {
      setError("A grocery list can have at most 1000 items.");
      return false;
    }
    if (!begin("calculating")) {
      return false;
    }
    setError(null);
    try {
      const preview = await previewGroceryDraft(listId, { ...next, items: withTicks(next.items, ticksRef.current) });
      const latest = loadedRef.current ?? current;
      const draft = draftFromPreview(preview, next.pantryItemIds);
      commit({ ...latest, draft: { ...draft, items: withTicks(draft.items, ticksSince(current.draft.items, latest.draft.items)) }, preview });
      saveSoon();
      return true;
    } catch (cause) {
      setError(calculationError(cause));
      return false;
    } finally {
      finish();
    }
  }

  /** Recipe ideas depend on unsaved edits, so they are refreshed when someone asks for them. */
  async function refreshRecommendations() {
    await waitForAutosave();
    const current = loadedRef.current;
    if (!current || busyRef.current) {
      return;
    }
    try {
      const { recommendations } = await previewGroceryDraft(listId, current.draft);
      const latest = loadedRef.current;
      if (latest && latest.draft.recipes === current.draft.recipes) {
        commit({ ...latest, preview: { ...latest.preview, recommendations } });
      }
    } catch {
      // The last ideas are still useful.
    }
  }

  function updateItem(lineKey: string, change: Partial<GroceryItem>) {
    const current = loadedRef.current;
    if (current) {
      commit({ ...current, draft: {
        ...current.draft,
        items: current.draft.items.map((item) => item.lineKey === lineKey ? { ...item, ...change } : item),
      } });
      setError(null);
      // Undoing an edit while it is being saved still needs a save of its own.
      if (hasUnsavedChanges() || autosave.hasUnsaved()) {
        saveSoon();
      }
    }
  }

  function removeItem(lineKey: string) {
    const current = loadedRef.current;
    if (current) {
      commit({ ...current, draft: { ...current.draft, items: current.draft.items.filter((item) => item.lineKey !== lineKey) } });
      setError(null);
      saveSoon();
    }
  }

  /** Takes everything off the list. Its recipes and plan go too, or their ingredients would come back. */
  async function clearList(): Promise<boolean> {
    await waitForAutosave();
    const current = loadedRef.current;
    if (!current) {
      return false;
    }
    const before = { draft: withPurchases(withTicks(current.draft.items, ticksRef.current), current), preview: current.preview };
    const isCleared = await changeSources({ importedWeeklyPlanId: null, recipes: [], pantryItemIds: [], items: [] });
    if (isCleared) {
      setCleared(before);
    }
    return isCleared;
  }

  async function undoClear() {
    await waitForAutosave();
    const current = loadedRef.current;
    if (current && cleared && isEmptyDraft(current.draft)) {
      commit({ ...current, ...cleared });
      setCleared(null);
      setError(null);
      saveSoon();
    }
  }

  /** Saves the draft over the saved list. Throws if that fails. */
  async function saveDraft(current: Loaded): Promise<GroceryList> {
    const sentTicks = ticksRef.current;
    const sent = { ...current.draft, items: withTicks(current.draft.items, sentTicks) };
    const list = await saveGroceryDraft(listId, sent, current.list.revision);
    const latest = loadedRef.current ?? current;
    commit({
      ...latest, list,
      draft: { ...latest.draft, items: withTicks(latest.draft.items, sentTicks) },
      cleanFingerprint: groceryDraftFingerprint(sent),
    });
    onSaved(list);
    return list;
  }

  /** Continue from a newer saved list, dropping the draft. Call it from `updateSaved`. */
  async function adoptList(list: GroceryList): Promise<void> {
    try {
      const preview = await previewGroceryDraft(listId, savedDraft(list));
      const draft = draftFromPreview(preview);
      commit({ list, draft, preview, cleanFingerprint: groceryDraftFingerprint(draft) });
      onSaved(list);
    } catch {
      if (loadedRef.current) {
        commit({ ...loadedRef.current, list });
      }
      setError("The list was saved but could not be refreshed. Reload it to see the latest items.");
    }
  }

  /** Runs a change to the saved list once every edit and tick is saved, since each advances its revision. */
  async function updateSaved(work: (saved: GroceryList) => Promise<void>): Promise<void> {
    if (!await autosave.flush()) {
      setError("Your latest changes are not saved yet. Check your connection, then try again.");
      return;
    }
    if (!begin("updating")) {
      return;
    }
    try {
      if (await settleTicks() && loadedRef.current) {
        await work(loadedRef.current.list);
      }
    } finally {
      finish();
    }
  }

  /** Record a tick the server has saved, without touching other unsaved edits. */
  function confirmTick(lineKey: string, checked: boolean, revision: number) {
    const current = loadedRef.current;
    if (!current) {
      return;
    }
    const tick = new Map([[lineKey, checked]]);
    commit({
      ...current,
      list: { ...current.list, revision, items: withTicks(current.list.items, tick) },
      draft: { ...current.draft, items: withTicks(current.draft.items, tick) },
      cleanFingerprint: withSavedGroceryCheck(current.cleanFingerprint, lineKey, checked),
    });
  }

  /** Show what another device changed, unless that would drop edits made here. Saving those reports the conflict. */
  async function showLatest(list: GroceryList) {
    const before = loadedRef.current;
    if (!before || hasUnsavedChanges() || busyRef.current) {
      return;
    }
    const preview = await previewGroceryDraft(listId, savedDraft(list)).catch(() => null);
    if (preview && loadedRef.current === before && !busyRef.current) {
      const draft = draftFromPreview(preview);
      commit({ list, draft, preview, cleanFingerprint: groceryDraftFingerprint(draft) });
      onSaved(list);
    }
  }

  async function saveTick(lineKey: string, checked: boolean) {
    const current = loadedRef.current;
    if (!current?.draft.items.some((item) => item.lineKey === lineKey)) {
      return;
    }
    let saved = current.list;
    if (!saved.items.some((item) => item.lineKey === lineKey)) {
      // A new item has to be on the saved list before it can be ticked.
      saved = await saveDraft(current);
      if (saved.items.find((item) => item.lineKey === lineKey)?.checked === checked) {
        return;
      }
    }
    // No revision: the server applies the tick on top of changes from other devices.
    const result = await saveGroceryCheck(listId, lineKey, checked);
    const isLatest = !result.list || result.revision === saved.revision + 1;
    confirmTick(lineKey, checked, isLatest ? result.revision : saved.revision);
    if (!isLatest && result.list) {
      await showLatest(result.list);
    }
  }

  async function reloadAfterMissingItem() {
    const latest = await fetchGroceryList(listId);
    if (hasUnsavedChanges()) {
      setError(CHANGED_ELSEWHERE);
    } else {
      await showLatest(latest);
    }
  }

  // One queue for the life of this list. Its callbacks read refs, never values from a render.
  const syncRef = useRef<ReturnType<typeof createCheckSync> | null>(null);
  function getSync() {
    syncRef.current ??= createCheckSync({
      saveCheck: saveTick,
      reloadList: reloadAfterMissingItem,
      classifyError: classifyTickError,
      onPendingChange: (pending) => {
        ticksRef.current = pending;
        setTicks(pending);
      },
    });
    return syncRef.current;
  }

  /** Saves waiting ticks. Resolves to whether all of them are saved. */
  async function flushTicks(): Promise<boolean> {
    const result = await getSync().flush();
    setTicksOffline(result.status === "offline");
    if (result.status === "rejected") {
      setError(isConflict(result.error) ? CHANGED_ELSEWHERE : blockedMessage(result.error) ?? "Could not save your latest check marks. Please try again.");
    }
    return result.status === "saved";
  }

  const hasTicksToSave = () => ticksRef.current.size > 0 || Boolean(syncRef.current?.isSaving());

  async function settleTicks(): Promise<boolean> {
    if (!hasTicksToSave()) {
      return true;
    }
    const isSaved = await flushTicks();
    if (!isSaved && ticksRef.current.size > 0) {
      setError("Your latest check marks are not saved yet. Check your connection, then try again.");
    }
    return isSaved;
  }

  /** Ticks an item at once and saves it in the background. Resolves to whether every tick is saved. */
  async function tickItem(lineKey: string, checked: boolean): Promise<boolean> {
    setError(null);
    getSync().set(lineKey, checked);
    await waitForAutosave();
    // A change to the saved list goes first. The effect below saves the tick after it.
    return busyRef.current === null || busyRef.current === "calculating" ? flushTicks() : false;
  }

  const retryTicks = useEffectEvent(() => {
    if (!syncRef.current?.isSaving()) {
      void flushTicks();
    }
  });

  useEffect(() => {
    if (ticks.size === 0 || (busy !== null && busy !== "calculating")) {
      return;
    }
    const timer = setTimeout(retryTicks, ticksOffline ? OFFLINE_RETRY_MS : 0);
    return () => clearTimeout(timer);
  }, [busy, ticks, ticksOffline]);

  /** Take the new name and revision after a rename, leaving the draft alone. */
  function confirmRename(list: GroceryList) {
    const current = loadedRef.current;
    if (current) {
      commit({ ...current, list: { ...current.list, name: list.name, revision: list.revision } });
    }
  }

  const draft = useMemo(() => loaded && { ...loaded.draft, items: withTicks(loaded.draft.items, ticks) }, [loaded, ticks]);

  return {
    list: loaded?.list ?? null,
    draft,
    preview: loaded?.preview ?? null,
    savedList: () => loadedRef.current?.list ?? null,
    loadFailed,
    busy: busy === "autosaving" ? null : busy,
    error: (autosave.state === "rejected" ? blocked : null) ?? SAVE_ERRORS[autosave.state] ?? error,
    saveState: autosave.state,
    clearError: () => setError(null),
    changeSources,
    refreshRecommendations,
    updateItem,
    removeItem,
    clearList,
    undoClear,
    /** The list was just cleared and nothing has been added since. */
    canUndoClear: cleared !== null && loaded !== null && isEmptyDraft(loaded.draft),
    /** Saves now instead of in a moment. Resolves to whether everything is saved. */
    save: autosave.flush,
    /** Drops edits that could not be saved. */
    discardChanges: autosave.discard,
    updateSaved,
    adoptList,
    tickItem,
    /** Ticks are waiting to be saved. */
    hasPendingTicks: ticks.size > 0,
    /** Ticks could not be saved yet and will be tried again. */
    ticksOffline: ticksOffline && ticks.size > 0,
    confirmRename,
  };
}

export type GroceryDraftApi = ReturnType<typeof useGroceryDraft>;
