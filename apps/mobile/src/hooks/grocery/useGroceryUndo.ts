import { isGroceryListResponse, isManualGroceryItem, MAX_GROCERY_ITEMS, type GroceryItem, type GroceryList } from "@pantry/shared/grocery";
import { useEffect, useRef, useState } from "react";

import { ApiError, getJson, putJson } from "@/api/client";
import { listPath } from "@/grocery/api";
import type { GroceryListApi } from "@/hooks/grocery/useGroceryList";

const UNDO_MS = 7000;
/** Longer than for one item, since there is more to lose. */
const UNDO_CLEAR_MS = 20_000;
type Removal = { id: number; listId: string; entries: { item: GroceryItem; index: number }[] };

/** Removing items, with a short time to bring them back. */
export function useGroceryUndo(groceries: GroceryListApi, token: string) {
  const [removal, setRemoval] = useState<Removal | null>(null);
  /** The list before it was cleared, and the revision that cleared it. */
  const [cleared, setCleared] = useState<{ before: GroceryList; revision: number } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const removalId = useRef(0);
  const { list } = groceries;
  const visible = removal && list?.id === removal.listId ? removal : null;

  useEffect(() => {
    if (!removal || isRestoring) return;
    const timer = setTimeout(() => setRemoval((current) => current?.id === removal.id ? null : current), UNDO_MS);
    return () => clearTimeout(timer);
  }, [isRestoring, removal]);

  // Any later change to the list is newer than the clear, so it can no longer be undone.
  const canUndoClear = cleared !== null && list?.id === cleared.before.id && list.revision === cleared.revision;

  useEffect(() => {
    if (!cleared || isRestoring) return;
    const timer = setTimeout(() => setCleared((current) => current === cleared ? null : current), UNDO_CLEAR_MS);
    return () => clearTimeout(timer);
  }, [cleared, isRestoring]);

  const saveList = async ({ id, revision }: GroceryList, { importedWeeklyPlanId, recipes, items }: Pick<GroceryList, "importedWeeklyPlanId" | "recipes" | "items">) =>
    (await putJson(listPath(id), { expectedRevision: revision, importedWeeklyPlanId, recipes, items }, isGroceryListResponse, token)).list;

  /** Takes everything off the list. Its recipes and plan go too, or their ingredients would come back. */
  async function clearList(): Promise<void> {
    groceries.setError(null);
    await groceries.runChange(async () => {
      const before = await groceries.settleChecks();
      if (!before) return false;
      const saved = await saveList(before, { importedWeeklyPlanId: null, recipes: [], items: [] });
      setRemoval(null);
      setCleared({ before, revision: saved.revision });
      groceries.acceptList(saved);
      return true;
    }, (caught) => groceries.handleError(caught, "Unable to clear this list."));
  }

  async function undoClear() {
    if (!cleared || !canUndoClear || isRestoring || !list) return;
    setIsRestoring(true);
    groceries.setError(null);
    await groceries.runChange(async () => {
      groceries.acceptList(await saveList(list, cleared.before));
      setCleared(null);
      return true;
    }, (caught) => {
      if (caught instanceof ApiError && caught.status === 400) {
        setCleared(null);
        groceries.setError("This list can’t be restored because a recipe or pantry item on it was deleted.");
      } else {
        groceries.handleError(caught, "Unable to restore this list. Tap Undo to retry.");
      }
    });
    setIsRestoring(false);
  }

  async function removeItem(item: GroceryItem): Promise<boolean> {
    if (!list) return false;
    const index = list.items.findIndex((row) => row.lineKey === item.lineKey);
    if (index < 0) return false;
    // Calculated items stay hidden on the list, so a recalculation does not bring them back.
    const saved = await groceries.saveItems(isManualGroceryItem(item)
      ? list.items.filter((row) => row.lineKey !== item.lineKey)
      : list.items.map((row) => row.lineKey === item.lineKey ? { ...row, dismissed: true } : row));
    if (saved) setRemoval((current) => ({
      id: ++removalId.current,
      listId: list.id,
      entries: [...(current?.listId === list.id ? current.entries : []), { item, index }],
    }));
    return saved;
  }

  async function undo() {
    if (!visible || isRestoring) return;
    setIsRestoring(true);
    groceries.setError(null);
    await groceries.runChange(async () => {
      if (!await groceries.settleChecks()) return false;
      const { list: latest } = await getJson(listPath(visible.listId), isGroceryListResponse, token, true);
      const items = [...latest.items];
      let restored = 0;
      let unavailable = 0;
      for (const { item, index } of [...visible.entries].sort((a, b) => a.index - b.index)) {
        const currentIndex = items.findIndex((row) => row.lineKey === item.lineKey);
        if (currentIndex >= 0) {
          if (items[currentIndex].dismissed) {
            // Keep any newer quantity or checked edits; only reverse the deletion.
            items[currentIndex] = { ...items[currentIndex], dismissed: false };
            restored += 1;
          }
        } else if (isManualGroceryItem(item) && items.length < MAX_GROCERY_ITEMS) {
          items.splice(Math.min(index, items.length), 0, item);
          restored += 1;
        } else {
          unavailable += 1;
        }
      }
      if (restored === 0) {
        setRemoval(null);
        groceries.setError(unavailable ? "These items changed and can no longer be restored." : "These items are already on your list.");
        return false;
      }
      const saved = await saveList(latest, { ...latest, items });
      setRemoval(null);
      groceries.setError(unavailable ? `${restored} restored. ${unavailable} could not be restored because the list changed.` : null);
      groceries.acceptList(saved);
      return true;
    }, (caught) => {
      const status = caught instanceof ApiError ? caught.status : undefined;
      if (status === 409) {
        groceries.setError("This list changed while restoring items. Tap Undo again to retry.");
      } else if (status === 400) {
        setRemoval(null);
        groceries.setError("These items can no longer be restored because their sources changed.");
      } else {
        groceries.handleError(caught, "Unable to restore these items. Tap Undo to retry.");
      }
    });
    setIsRestoring(false);
  }

  const removed = visible?.entries.map(({ item }) => item.name) ?? null;
  const removedText = !removed ? null : removed.length === 1 ? removed[0] : `${removed.length} items`;
  return {
    /** What the undo bar says, or null when there is nothing to undo. */
    message: canUndoClear ? "List cleared" : removedText && `${removedText} removed`,
    undoLabel: canUndoClear ? "Undo clearing the list" : `Undo removal of ${removedText}`,
    isRestoring, removeItem, clearList,
    undo: canUndoClear ? undoClear : undo,
  };
}
