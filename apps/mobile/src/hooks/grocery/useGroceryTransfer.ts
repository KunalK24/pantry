import { isGroceryListResponse, isGroceryTransferResponse, purchasedGroceryAmount, shouldCheckAtHome, type GroceryItem, type GroceryPreviewLine } from "@pantry/shared/grocery";
import { isPantryResponse, type PantryItem } from "@pantry/shared/pantry";
import { matchPhotoAmounts, photoFillNote } from "@pantry/shared/photo-amounts";
import { estimateUseBy } from "@pantry/shared/shelf-life";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import { Alert } from "react-native";

import { ApiError, getJson, postJson } from "@/api/client";
import { listPath } from "@/grocery/api";
import type { GroceryListApi } from "@/hooks/grocery/useGroceryList";
import { prepareImportPhoto } from "@/images/photo";
import { isPantryExtractionResponse } from "@/pantry/extraction";
import { isValidPantryDate } from "@/pantry/item";
import { hasAiConsent, setAiConsent } from "@/privacy/ai-consent";
import { localDateKey } from "@/recipes/cooking";

const PHOTO_TIMEOUT_MS = 100_000;

export type TransferDraft = {
  lineKey: string;
  purchaseInstanceId: string;
  name: string;
  quantity: string;
  unit: string;
  /** Any place up to 60 characters, like the pantry form. */
  location: string | null;
  /** Null until someone picks or clears a date, so the estimate is used. */
  expiresOn: string | null;
  action: "create" | "merge";
  pantryItemId: string | null;
  /** Left out of the pantry. */
  skipped: boolean;
};

/** The date a purchase will be saved with, or "" for none. One added to a pantry item keeps that item's date. */
export function transferUseBy(draft: TransferDraft, pantryItems: PantryItem[]): string {
  if (draft.action === "merge") return pantryItems.find(({ id }) => id === draft.pantryItemId)?.expiresOn ?? "";
  return draft.expiresOn ?? estimateUseBy(draft, localDateKey(new Date()));
}

/** Staples were most likely at home already, and amounts such as "to taste" cannot be stored. */
function startsSkipped(item: GroceryItem, line: GroceryPreviewLine | undefined): boolean {
  return (shouldCheckAtHome(item, line) && Boolean(item.store?.isCheck || line?.isStaple)) || !/^\d[\d\s./]*$/u.test(purchasedGroceryAmount(item).quantity);
}

/** The end of a shopping trip: moving purchases to the pantry, then starting again. */
export function useGroceryTransfer(groceries: GroceryListApi, { userId, token, onUnauthorized }: {
  userId: string; token: string; onUnauthorized: () => void;
}) {
  const [drafts, setDrafts] = useState<TransferDraft[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [askingConsent, setAskingConsent] = useState(false);
  const photoRef = useRef(false);

  const [loading, setLoading] = useState(false);

  /**
   * Opens the review straight away, then fills it in. Saving the last ticks and loading the pantry
   * run side by side, since on a slow connection each can take a few seconds.
   */
  async function openReview() {
    if (groceries.busy) { groceries.setError("Still saving your last change. Try again in a moment."); return false; }
    setError(null);
    setPhotoNote(null);
    setAskingConsent(false);
    setDrafts([]);
    setLoading(true);
    setIsOpen(true);
    const opened = await groceries.runChange(async () => {
      const pantryRequest = getJson("/api/pantry-items", isPantryResponse, token, true);
      // Settling can fail first; the pantry request's own failure is reported below.
      pantryRequest.catch(() => undefined);
      const current = await groceries.settleChecks();
      const eligible = current?.items.filter((item) => item.checked && !item.dismissed && !item.transferred && item.purchaseInstanceId) ?? [];
      if (!eligible.length) return false;
      setPantryItems((await pantryRequest).items);
      const lines = new Map(groceries.preview?.lines.map((line) => [line.id, line]));
      setDrafts(eligible.map((item) => ({
        lineKey: item.lineKey, purchaseInstanceId: item.purchaseInstanceId!, name: item.name,
        ...purchasedGroceryAmount(item), skipped: startsSkipped(item, lines.get(item.lineKey)), location: null, expiresOn: null,
        action: "create", pantryItemId: null,
      })));
      return true;
    }, (caught) => {
      if (caught instanceof ApiError && caught.status === 401) onUnauthorized();
      else groceries.setError(caught instanceof Error ? caught.message : "Unable to load pantry items for review.");
    });
    setLoading(false);
    // Errors show on the list, so the sheet gets out of the way.
    if (!opened) setIsOpen(false);
    return opened;
  }

  function updateDraft(lineKey: string, update: Partial<TransferDraft>) {
    setDrafts((current) => current.map((draft) => draft.lineKey === lineKey ? { ...draft, ...update } : draft));
    setError(null);
  }

  /** Reads amounts from a photo of the groceries and fills them in for the items it recognises. */
  async function fillFromPhoto(source: "camera" | "library") {
    if (photoRef.current) return;
    if (!hasAiConsent(userId)) { setError(null); setAskingConsent(true); return; }
    photoRef.current = true;
    setPhotoBusy(true);
    setError(null);
    try {
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setError("Allow camera access in Settings to take a photo of your groceries.");
        return;
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
      const picked = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = picked.canceled ? null : picked.assets[0];
      if (!asset) return;
      const photo = await prepareImportPhoto(asset.uri, asset.width, asset.height);
      const result = await postJson("/api/pantry-extractions", { type: "image", image: { mimeType: "image/jpeg", data: photo.data } },
        isPantryExtractionResponse, token, PHOTO_TIMEOUT_MS);
      const matched = matchPhotoAmounts(drafts, result.draft.items);
      const filled = new Map(matched.amounts.map((amount) => [amount.lineKey, amount]));
      // A new unit is a different lot, so it no longer adds to a matching pantry item.
      setDrafts((current) => current.map((draft) => {
        const amount = filled.get(draft.lineKey);
        if (!amount) return draft;
        const sameUnit = amount.unit.toLocaleLowerCase() === draft.unit.trim().toLocaleLowerCase();
        // A photographed item with an amount was bought, even if it started out skipped.
        return { ...draft, quantity: amount.quantity, unit: amount.unit, skipped: false,
          ...(sameUnit ? {} : { action: "create" as const, pantryItemId: null }) };
      }));
      setPhotoNote(photoFillNote(drafts, matched));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to read this photo. Try again.");
    } finally {
      photoRef.current = false;
      setPhotoBusy(false);
    }
  }

  /** iOS can't open the camera while the consent sheet is still closing, so the shopper taps again. */
  function allowPhotos() {
    setAiConsent(userId, true);
    setAskingConsent(false);
    setPhotoNote("Photos are allowed. Take or choose one to fill in your amounts.");
  }

  async function confirm() {
    const { list } = groceries;
    const included = drafts.filter((draft) => !draft.skipped);
    if (!list || !included.length) return;
    const invalid = included.find((draft) => !draft.quantity.trim() ||
      (draft.expiresOn && !isValidPantryDate(draft.expiresOn)) ||
      (draft.action === "merge" && !draft.pantryItemId));
    if (invalid) { setError(`Review quantity, expiration date, and matching pantry item for ${invalid.name}.`); return; }
    setError(null);
    await groceries.runChange(async () => {
      const result = await postJson(`${listPath(list.id)}/transfer-to-pantry`, {
        expectedRevision: list.revision,
        shoppingCycle: list.shoppingCycle ?? 1,
        items: included.map((draft) => ({
          lineKey: draft.lineKey, purchaseInstanceId: draft.purchaseInstanceId,
          quantity: draft.quantity.trim(), unit: draft.unit.trim(), location: draft.location,
          expiresOn: transferUseBy(draft, pantryItems) || null, action: draft.action,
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

  return { isOpen, loading, drafts, pantryItems, error, photoBusy, photoNote, fillFromPhoto,
    askingConsent, allowPhotos, closeConsent: () => setAskingConsent(false),
    openReview, updateDraft, confirm, close: () => setIsOpen(false), startNewTrip };
}

export type GroceryTransferApi = ReturnType<typeof useGroceryTransfer>;
