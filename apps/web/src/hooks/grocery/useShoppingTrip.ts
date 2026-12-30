"use client";

import type { GroceryItem } from "@pantry/shared/grocery";
import { useState } from "react";

import type { ReviewedTransferItem } from "@/components/GroceryTransferDialog";
import type { GroceryDraftApi } from "@/hooks/grocery/useGroceryDraft";
import { fetchGroceryList, isConflict, startShoppingCycle, transferGroceriesToPantry } from "@/lib/grocery-api";

/** Ticking items off, moving them to the pantry, and starting the next trip. */
export function useShoppingTrip(listId: string, editor: GroceryDraftApi) {
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [isTripBusy, setIsTripBusy] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function toggleItem(item: GroceryItem, completesList: boolean) {
    const checked = !item.checked;
    const isSaved = await editor.tickItem(item.lineKey, checked);
    // Someone may have unticked an item while the last tick was saving.
    if (isSaved && checked && completesList && editor.savedList()?.items.every((saved) => saved.dismissed || saved.checked)) {
      openTransfer();
    }
  }

  function openTransfer() {
    setTripError(null);
    setIsTransferOpen(true);
  }

  /** Opens the review at any point in the trip, once the latest ticks are saved so none are left out. */
  async function reviewTransfer() {
    await editor.updateSaved(async () => openTransfer());
  }

  /** Opens the receipt scan, once the latest ticks are saved so its matches are right. */
  async function scanReceipt() {
    await editor.updateSaved(async () => setIsScanOpen(true));
  }

  /** Shows what a saved receipt ticked off. */
  async function adoptReceipt() {
    try {
      await editor.updateSaved(async () => editor.adoptList(await fetchGroceryList(listId)));
    } catch {
      setTripError("Your receipt was saved, but this list could not be refreshed.");
    }
  }

  async function transfer(items: ReviewedTransferItem[]) {
    setIsTripBusy(true);
    setTripError(null);
    try {
      await editor.updateSaved(async (saved) => {
        const list = await transferGroceriesToPantry(listId, {
          expectedRevision: saved.revision, shoppingCycle: saved.shoppingCycle ?? 1, items,
        });
        setIsTransferOpen(false);
        setMessage(`${items.length} item${items.length === 1 ? "" : "s"} added to pantry.`);
        await editor.adoptList(list);
      });
    } catch (error) {
      setTripError(isConflict(error)
        ? "This shopping trip changed. Reload the list before transferring items."
        : "Could not add these items to pantry. Review the amounts and try again.");
    } finally {
      setIsTripBusy(false);
    }
  }

  async function resetTrip() {
    if (!window.confirm("Reset this shopping trip? Purchased checkmarks will be cleared.")) {
      return;
    }
    setIsTripBusy(true);
    setTripError(null);
    try {
      await editor.updateSaved(async (saved) => {
        const list = await startShoppingCycle(listId, saved.revision);
        setMessage("Shopping trip reset. Purchase checkmarks are clear.");
        await editor.adoptList(list);
      });
    } catch (error) {
      setTripError(isConflict(error)
        ? "This list changed elsewhere. Reload before starting a new trip."
        : "Could not reset the shopping trip.");
    } finally {
      setIsTripBusy(false);
    }
  }

  return {
    isTripBusy,
    tripError,
    message,
    isTransferOpen,
    reviewTransfer,
    isScanOpen,
    scanReceipt,
    closeScan: () => setIsScanOpen(false),
    adoptReceipt,
    closeTransfer: () => setIsTransferOpen(false),
    toggleItem,
    transfer,
    resetTrip,
  };
}

export type ShoppingTrip = ReturnType<typeof useShoppingTrip>;
