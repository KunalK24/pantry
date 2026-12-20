import { isGroceryListResponse, isManualGroceryItem, MAX_GROCERY_ITEMS, type GroceryItem } from "@pantry/shared/grocery";
import { useEffect, useRef, useState } from "react";

import { ApiError, getJson, putJson } from "@/api/client";
import { listPath } from "@/grocery/api";
import type { GroceryListApi } from "@/hooks/grocery/useGroceryList";

const UNDO_MS = 7000;
type Removal = { id: number; listId: string; entries: { item: GroceryItem; index: number }[] };

/** Removing items, with a short time to bring them back. */
export function useGroceryUndo(groceries: GroceryListApi, token: string) {
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const removalId = useRef(0);
  const { list } = groceries;
  const visible = removal && list?.id === removal.listId ? removal : null;

  useEffect(() => {
    if (!removal || isRestoring) return;
    const timer = setTimeout(() => setRemoval((current) => current?.id === removal.id ? null : current), UNDO_MS);
    return () => clearTimeout(timer);
  }, [isRestoring, removal]);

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
      const { list: saved } = await putJson(listPath(latest.id), {
        expectedRevision: latest.revision,
        importedWeeklyPlanId: latest.importedWeeklyPlanId,
        recipes: latest.recipes,
        items,
      }, isGroceryListResponse, token);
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

  return { removedNames: visible?.entries.map(({ item }) => item.name) ?? null, isRestoring, removeItem, undo };
}
