import { isGroceryListResponse, isGroceryTransferResponse, shownGroceryQuantity, shownGroceryUnit } from "@pantry/shared/grocery";
import { isPantryResponse, type PantryItem, type PantryLocation } from "@pantry/shared/pantry";
import { useState } from "react";
import { Alert } from "react-native";

import { ApiError, getJson, postJson } from "@/api/client";
import { listPath } from "@/grocery/api";
import type { GroceryListApi } from "@/hooks/grocery/useGroceryList";
import { isValidPantryDate } from "@/pantry/item";

export type TransferDraft = {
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

/** The end of a shopping trip: moving purchases to the pantry, then starting again. */
export function useGroceryTransfer(groceries: GroceryListApi, { token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [drafts, setDrafts] = useState<TransferDraft[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openReview() {
    setError(null);
    return groceries.runChange(async () => {
      const current = await groceries.settleChecks();
      const eligible = current?.items.filter((item) => item.checked && !item.dismissed && !item.transferred && item.purchaseInstanceId) ?? [];
      if (!eligible.length) return false;
      setPantryItems((await getJson("/api/pantry-items", isPantryResponse, token, true)).items);
      setDrafts(eligible.map((item) => ({
        lineKey: item.lineKey, purchaseInstanceId: item.purchaseInstanceId!, name: item.name,
        quantity: shownGroceryQuantity(item), unit: shownGroceryUnit(item), location: null, expiresOn: "",
        action: "create", pantryItemId: null,
      })));
      setIsOpen(true);
      return true;
    }, (caught) => {
      if (caught instanceof ApiError && caught.status === 401) onUnauthorized();
      else groceries.setError(caught instanceof Error ? caught.message : "Unable to load pantry items for review.");
    });
  }

  function updateDraft(lineKey: string, update: Partial<TransferDraft>) {
    setDrafts((current) => current.map((draft) => draft.lineKey === lineKey ? { ...draft, ...update } : draft));
    setError(null);
  }

  async function confirm() {
    const { list } = groceries;
    if (!list || !drafts.length) return;
    const invalid = drafts.find((draft) => !draft.quantity.trim() ||
      (draft.expiresOn.trim() && !isValidPantryDate(draft.expiresOn.trim())) ||
      (draft.action === "merge" && !draft.pantryItemId));
    if (invalid) { setError(`Review quantity, expiration date, and matching pantry item for ${invalid.name}.`); return; }
    setError(null);
    await groceries.runChange(async () => {
      const result = await postJson(`${listPath(list.id)}/transfer-to-pantry`, {
        expectedRevision: list.revision,
        shoppingCycle: list.shoppingCycle ?? 1,
        items: drafts.map((draft) => ({
          lineKey: draft.lineKey, purchaseInstanceId: draft.purchaseInstanceId,
          quantity: draft.quantity.trim(), unit: draft.unit.trim(), location: draft.location,
          expiresOn: draft.expiresOn.trim() || null, action: draft.action,
          ...(draft.action === "merge" ? { pantryItemId: draft.pantryItemId } : {}),
        })),
      }, isGroceryTransferResponse, token);
      groceries.acceptList(result.list);
      groceries.setError(null);
      setIsOpen(false);
      Alert.alert("Added to pantry", `${result.transferred.length} purchased ${result.transferred.length === 1 ? "item was" : "items were"} added.`);
      return true;
    }, (caught) => {
      const status = caught instanceof ApiError ? caught.status : undefined;
      if (status === 409) {
        setIsOpen(false);
        void groceries.recoverConflict(list.id);
      } else if (status === 401) onUnauthorized();
      else setError(caught instanceof Error ? caught.message : "Unable to add items to pantry. Review and try again.");
    });
  }

  function startNewTrip() {
    Alert.alert("Start a new shopping trip?", "Purchased checkboxes will reset. Items already added to your pantry will stay there.", [
      { text: "Cancel", style: "cancel" },
      { text: "Start new trip", onPress: () => {
        groceries.setError(null);
        void groceries.runChange(async () => {
          const current = await groceries.settleChecks();
          if (!current) return false;
          const result = await postJson(`${listPath(current.id)}/shopping-cycle`,
            { expectedRevision: current.revision }, isGroceryListResponse, token);
          groceries.acceptList(result.list);
          return true;
        }, (caught) => groceries.handleError(caught, "Unable to start a new shopping trip."));
      } },
    ]);
  }

  return { isOpen, drafts, pantryItems, error, openReview, updateDraft, confirm, close: () => setIsOpen(false), startNewTrip };
}

export type GroceryTransferApi = ReturnType<typeof useGroceryTransfer>;
