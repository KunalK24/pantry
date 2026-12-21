"use client";

import type { GroceryItem, GroceryList } from "@pantry/shared/grocery";
import { useState } from "react";

import type { ReviewedTransferItem } from "@/components/GroceryTransferDialog";
import type { GroceryDraftApi } from "@/hooks/grocery/useGroceryDraft";
import { fetchGroceryList, GroceryRequestError, isConflict, saveGroceryCheck, startShoppingCycle, transferGroceriesToPantry } from "@/lib/grocery-api";

const CHANGED_ELSEWHERE = "This list changed elsewhere. Your edits are still here; reload before checking items.";
const NOT_CONFIRMED = "Could not save this purchase. Please try again.";

function checkError(error: unknown) {
  return error instanceof GroceryRequestError && (error.status === 409 || error.status === 404)
    ? CHANGED_ELSEWHERE : NOT_CONFIRMED;
}

/** Ticking items off, moving them to the pantry, and starting the next trip. */
export function useShoppingTrip(listId: string, editor: GroceryDraftApi) {
  const [checkingKey, setCheckingKey] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isTripBusy, setIsTripBusy] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  /** Save a tick. With no unsaved edits it lands on the latest list, even if another device changed it. */
  async function saveCheck(item: GroceryItem, checked: boolean, saved: GroceryList): Promise<"saved" | "replaced"> {
    if (editor.isDirty) {
      // Unsaved edits are based on this revision, so the tick must not skip past other changes.
      const { revision } = await saveGroceryCheck(listId, item.lineKey, checked, saved.revision);
      editor.confirmCheck(item.lineKey, checked, revision);
      return "saved";
    }
    const result = await saveGroceryCheck(listId, item.lineKey, checked);
    if (!result.list || result.revision === saved.revision + 1) {
      editor.confirmCheck(item.lineKey, checked, result.revision);
      return "saved";
    }
    await editor.adoptList(result.list);
    return "replaced";
  }

  /** A lost response may still have been saved, so look before asking for another try. */
  async function wasCheckSaved(item: GroceryItem, checked: boolean, saved: GroceryList) {
    const latest = await fetchGroceryList(listId).catch(() => null);
    if (latest?.revision !== saved.revision + 1 ||
      latest.items.find((candidate) => candidate.lineKey === item.lineKey)?.checked !== checked) {
      return false;
    }
    editor.confirmCheck(item.lineKey, checked, latest);
    return true;
  }

  async function toggleItem(item: GroceryItem, completesList: boolean) {
    const checked = !item.checked;
    setCheckingKey(item.lineKey);
    setPurchaseError(null);
    editor.clearError();
    try {
      let saved = editor.savedList();
      if (!saved?.items.some((candidate) => candidate.lineKey === item.lineKey)) {
        // New items need to be on the saved list before they can be ticked.
        saved = await editor.save();
        if (!saved) {
          setPurchaseError("Save the list before checking this new item.");
          return;
        }
      }
      editor.updateItem(item.lineKey, { checked });
      let isSaved = false;
      try {
        isSaved = await saveCheck(item, checked, saved) === "saved";
      } catch (error) {
        const message = checkError(error);
        isSaved = message === NOT_CONFIRMED && await wasCheckSaved(item, checked, saved);
        if (!isSaved) {
          editor.updateItem(item.lineKey, { checked: item.checked });
          setPurchaseError(message);
        }
      }
      if (isSaved && checked && completesList) {
        openTransfer();
      }
    } finally {
      setCheckingKey(null);
    }
  }

  function openTransfer() {
    setTripError(null);
    setIsTransferOpen(true);
  }

  async function transfer(items: ReviewedTransferItem[]) {
    const saved = editor.savedList();
    if (!saved || editor.hasUnsavedChanges() || isTripBusy) {
      return;
    }
    setIsTripBusy(true);
    setTripError(null);
    try {
      const list = await transferGroceriesToPantry(listId, {
        expectedRevision: saved.revision, shoppingCycle: saved.shoppingCycle ?? 1, items,
      });
      setIsTransferOpen(false);
      setMessage(`${items.length} item${items.length === 1 ? "" : "s"} added to pantry.`);
      await editor.adoptList(list);
    } catch (error) {
      setTripError(isConflict(error)
        ? "This shopping trip changed. Reload the list before transferring items."
        : "Could not add these items to pantry. Review the amounts and try again.");
    } finally {
      setIsTripBusy(false);
    }
  }

  async function resetTrip() {
    const saved = editor.savedList();
    if (!saved || editor.hasUnsavedChanges() || isTripBusy ||
      !window.confirm("Reset this shopping trip? Purchased checkmarks will be cleared.")) {
      return;
    }
    setIsTripBusy(true);
    setTripError(null);
    try {
      const list = await startShoppingCycle(listId, saved.revision);
      setMessage("Shopping trip reset. Purchase checkmarks are clear.");
      await editor.adoptList(list);
    } catch (error) {
      setTripError(isConflict(error)
        ? "This list changed elsewhere. Reload before starting a new trip."
        : "Could not reset the shopping trip.");
    } finally {
      setIsTripBusy(false);
    }
  }

  return {
    isBusy: checkingKey !== null || isTripBusy,
    isChecking: checkingKey !== null,
    isTripBusy,
    purchaseError,
    tripError,
    message,
    isTransferOpen,
    openTransfer,
    closeTransfer: () => setIsTransferOpen(false),
    toggleItem,
    transfer,
    resetTrip,
  };
}

export type ShoppingTrip = ReturnType<typeof useShoppingTrip>;
