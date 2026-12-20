"use client";

import {
  MAX_GROCERY_ITEMS, MAX_GROCERY_RECIPES, selectedPantryItemIds,
  type GroceryItem, type GroceryList, type GroceryPreview,
} from "@pantry/shared/grocery";
import { useEffect, useRef, useState } from "react";

import { fetchGroceryList, GroceryRequestError, isAbortError, isConflict, previewGroceryDraft, saveGroceryDraft } from "@/lib/grocery-api";
import { draftFromPreview, groceryDraftFingerprint, withSavedGroceryCheck, type GroceryDraft } from "@/lib/grocery-draft-state";

type Loaded = {
  /** The list as last saved. */
  list: GroceryList;
  draft: GroceryDraft;
  /** The server's latest calculation, for details the saved items do not carry. */
  preview: GroceryPreview;
  /** Fingerprint of the draft when it last matched the saved list. */
  cleanFingerprint: string;
};

export type GroceryBusy = "loading" | "calculating" | "saving" | null;

const savedDraft = (list: GroceryList): GroceryDraft => ({
  importedWeeklyPlanId: list.importedWeeklyPlanId,
  recipes: list.recipes,
  pantryItemIds: selectedPantryItemIds(list.items),
  items: list.items,
});

function calculationError(error: unknown) {
  return error instanceof GroceryRequestError && error.status === 400
    ? error.message.includes("at most")
      ? "A grocery list can have at most 1000 items."
      : "A recipe or pantry item on this list no longer exists. Reload the list to continue."
    : "The list could not be updated. Please try again.";
}

/**
 * One grocery list and the unsaved changes to it. The server calculates the items
 * whenever the recipes or pantry picks change; edits to single items stay here until saved.
 */
export function useGroceryDraft(listId: string, onSaved: (list: GroceryList) => void) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<GroceryBusy>("loading");
  const [error, setError] = useState<string | null>(null);
  // Requests outlive the render that started them, so they read the latest state here.
  const loadedRef = useRef<Loaded | null>(null);

  const busyRef = useRef<GroceryBusy>("loading");

  /** Only one change at a time, even for two clicks in the same moment. */
  function begin(next: Exclude<GroceryBusy, null>) {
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

  const isDirty = loaded !== null && groceryDraftFingerprint(loaded.draft) !== loaded.cleanFingerprint;

  function hasUnsavedChanges() {
    const current = loadedRef.current;
    return current !== null && groceryDraftFingerprint(current.draft) !== current.cleanFingerprint;
  }

  /** Change what the list is built from. The draft stays as it was if this fails. */
  async function changeSources(change: Partial<GroceryDraft>): Promise<boolean> {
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
      const preview = await previewGroceryDraft(listId, next);
      commit({ ...current, draft: draftFromPreview(preview, next.pantryItemIds), preview });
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
    }
  }

  function removeItem(lineKey: string) {
    const current = loadedRef.current;
    if (current) {
      commit({ ...current, draft: { ...current.draft, items: current.draft.items.filter((item) => item.lineKey !== lineKey) } });
      setError(null);
    }
  }

  async function save(): Promise<GroceryList | null> {
    const current = loadedRef.current;
    if (!current || !begin("saving")) {
      return null;
    }
    setError(null);
    try {
      const list = await saveGroceryDraft(listId, current.draft, current.list.revision);
      commit({ ...current, list, cleanFingerprint: groceryDraftFingerprint(current.draft) });
      onSaved(list);
      return list;
    } catch (cause) {
      setError(isConflict(cause)
        ? "This grocery list changed elsewhere. Reload it before saving."
        : "Unable to save grocery list. Your changes are still here.");
      return null;
    } finally {
      finish();
    }
  }

  /** Continue from a newer saved list, dropping the draft. */
  async function adoptList(list: GroceryList): Promise<boolean> {
    const current = loadedRef.current;
    if (!current || !begin("calculating")) {
      return false;
    }
    try {
      const preview = await previewGroceryDraft(listId, savedDraft(list));
      const draft = draftFromPreview(preview);
      commit({ list, draft, preview, cleanFingerprint: groceryDraftFingerprint(draft) });
      onSaved(list);
      return true;
    } catch {
      commit({ ...current, list });
      setError("The list was saved but could not be refreshed. Reload it to see the latest items.");
      return false;
    } finally {
      finish();
    }
  }

  /** Record a tick the server has saved, without touching other unsaved edits. */
  function confirmCheck(lineKey: string, checked: boolean, saved: GroceryList | number) {
    const current = loadedRef.current;
    if (!current) {
      return;
    }
    const withCheck = (items: GroceryItem[]) => items.map((item) => item.lineKey === lineKey ? { ...item, checked } : item);
    commit({
      ...current,
      list: typeof saved === "number"
        ? { ...current.list, revision: saved, items: withCheck(current.list.items) }
        : saved,
      draft: { ...current.draft, items: withCheck(current.draft.items) },
      cleanFingerprint: withSavedGroceryCheck(current.cleanFingerprint, lineKey, checked),
    });
  }

  /** Take the new name and revision after a rename, leaving the draft alone. */
  function confirmRename(list: GroceryList) {
    const current = loadedRef.current;
    if (current) {
      commit({ ...current, list: { ...current.list, name: list.name, revision: list.revision } });
    }
  }

  return {
    list: loaded?.list ?? null,
    draft: loaded?.draft ?? null,
    preview: loaded?.preview ?? null,
    savedList: () => loadedRef.current?.list ?? null,
    isDirty,
    hasUnsavedChanges,
    loadFailed,
    busy,
    error,
    clearError: () => setError(null),
    changeSources,
    refreshRecommendations,
    updateItem,
    removeItem,
    save,
    adoptList,
    confirmCheck,
    confirmRename,
  };
}

export type GroceryDraftApi = ReturnType<typeof useGroceryDraft>;
