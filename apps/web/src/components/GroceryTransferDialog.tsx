"use client";

import { matchPhotoAmounts, photoFillNote } from "@pantry/shared/photo-amounts";
import { estimateUseBy } from "@pantry/shared/shelf-life";

import DialogHeader from "@/components/DialogHeader";
import PhotoPicker from "@/components/PhotoPicker";
import UseByDateInput from "@/components/UseByDateInput";
import { clientFetch } from "@/lib/client-cache";
import { combineCompatibleIngredientQuantities, isPositiveIngredientQuantity } from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { readPantryPhoto } from "@/lib/pantry-photo";
import { formatLocalDate } from "@/lib/week";
import { useEffect, useRef, useState, type FormEvent } from "react";

type TransferItem = {
  lineKey: string;
  purchaseInstanceId: string;
  name: string;
  quantity: string;
  unit: string;
  /** A staple the shopper most likely had at home. It starts unselected, like items with no countable amount. */
  isCheck?: boolean;
};

type PantryTarget = {
  id: string;
  name: string;
  quantity: string | null;
  unit: string | null;
  location: string | null;
  expiresOn: string | null;
};

export type ReviewedTransferItem = {
  lineKey: string;
  purchaseInstanceId: string;
  quantity: string;
  unit: string;
  location: string | null;
  expiresOn: string | null;
  action: "create" | "merge";
  pantryItemId?: string;
};

type TransferRow = TransferItem & {
  included: boolean;
  location: string;
  /** Null until someone picks or clears a date, so the estimate is used. */
  expiresOn: string | null;
  pantryItemId: string;
};

/** The date a purchase will be saved with, or "" for none. One added to a pantry item keeps that item's date. */
function transferUseBy(row: TransferRow, targets: PantryTarget[]): string {
  if (row.pantryItemId) { return targets.find((target) => target.id === row.pantryItemId)?.expiresOn ?? ""; }
  return row.expiresOn ?? estimateUseBy(row, formatLocalDate(new Date()));
}

const LOCATIONS = ["Fridge", "Pantry", "Cupboard", "Freezer", "Spice Cabinet"];

function isPantryTarget(value: unknown): value is PantryTarget {
  return typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "name" in value && typeof value.name === "string" &&
    "quantity" in value && (typeof value.quantity === "string" || value.quantity === null) &&
    "unit" in value && (typeof value.unit === "string" || value.unit === null) &&
    "location" in value && (typeof value.location === "string" || value.location === null) &&
    "expiresOn" in value && (typeof value.expiresOn === "string" || value.expiresOn === null);
}

export default function GroceryTransferDialog({
  items,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  items: TransferItem[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (items: ReviewedTransferItem[]) => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const photoRequestRef = useRef<AbortController | null>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const [rows, setRows] = useState<TransferRow[]>(() => items.map((item, index) => ({
    ...item, included: index < 100 && !item.isCheck && isPositiveIngredientQuantity(item.quantity), location: "Pantry", expiresOn: null, pantryItemId: "",
  })));
  const [targets, setTargets] = useState<PantryTarget[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showPhotoFill, setShowPhotoFill] = useState(false);
  const [isReadingPhoto, setIsReadingPhoto] = useState(false);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (isConfirmingDiscard) { keepEditingRef.current?.focus(); }
  }, [isConfirmingDiscard]);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    clientFetch("/api/pantry-items", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok || typeof payload !== "object" || payload === null ||
          !("items" in payload) || !Array.isArray(payload.items) || !payload.items.every(isPantryTarget)) {
          throw new Error("Unable to load pantry items");
        }
        setTargets(payload.items);
      })
      .catch((cause: unknown) => {
        if (!(cause instanceof DOMException && cause.name === "AbortError")) {setLoadError(true);}
      });
    return () => controller.abort();
  }, []);

  useEffect(() => () => photoRequestRef.current?.abort(), []);

  /** Reads amounts from a photo of the groceries and fills them in for the items it recognises. */
  async function fillFromPhoto(photo: File) {
    if (photoRequestRef.current) { return; }
    const request = new AbortController();
    photoRequestRef.current = request;
    setIsReadingPhoto(true);
    setPhotoNote(null);
    setPhotoError(null);
    setValidationError(null);
    try {
      const seen = await readPantryPhoto(photo, request.signal);
      if (request.signal.aborted) { return; }
      // An amount that can't be stored counts as not seen, so it never replaces a usable one.
      const matched = matchPhotoAmounts(rows, seen.map((item) => ({
        name: item.name, unit: item.unit,
        quantity: item.quantity && isPositiveIngredientQuantity(item.quantity) ? item.quantity : undefined,
      })));
      const filled = new Map(matched.amounts.map((amount) => [amount.lineKey, amount]));
      if (filled.size > 0) {
        setRows((current) => current.map((row) => {
          const amount = filled.get(row.lineKey);
          // A photographed item with an amount was bought, even if it started out unselected.
          return amount ? { ...row, quantity: amount.quantity, unit: amount.unit, included: true, pantryItemId: "" } : row;
        }));
        setIsDirty(true);
      }
      setPhotoNote(photoFillNote(rows, matched));
    } catch (cause) {
      if (!request.signal.aborted) {
        setPhotoError(cause instanceof Error ? cause.message : "Unable to read this photo. Please try again.");
      }
    } finally {
      photoRequestRef.current = null;
      if (!request.signal.aborted) { setIsReadingPhoto(false); }
    }
  }

  function updateRow(lineKey: string, values: Partial<TransferRow>) {
    setRows((current) => current.map((row) => row.lineKey === lineKey ? { ...row, ...values } : row));
    setIsDirty(true);
    setValidationError(null);
  }

  function requestClose() {
    if (busy) { return; }
    if (isDirty) { setIsConfirmingDiscard(true); return; }
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isReadingPhoto) { return; }
    const selected = rows.filter((row) => row.included);
    if (selected.length === 0 || selected.length > 100 || selected.some((row) =>
      !isPositiveIngredientQuantity(row.quantity))) {
      setValidationError("Choose 1–100 items with a positive quantity.");
      return;
    }
    setValidationError(null);
    await onSubmit(selected.map((row) => ({
      lineKey: row.lineKey,
      purchaseInstanceId: row.purchaseInstanceId,
      quantity: row.quantity.trim(),
      unit: row.unit.trim(),
      location: row.location || null,
      expiresOn: transferUseBy(row, targets) || null,
      action: row.pantryItemId ? "merge" : "create",
      ...(row.pantryItemId ? { pantryItemId: row.pantryItemId } : {}),
    })));
  }

  return (
    <dialog
      aria-labelledby="grocery-transfer-title"
      className="pantry-dialog"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      ref={dialogRef}
    >
      <DialogHeader description="Review amounts and storage details before adding them." isCloseDisabled={busy} onClose={requestClose} title="Add purchased items to pantry" titleId="grocery-transfer-title" tone="groceries" />
      <form className="space-y-5 p-5 sm:p-7" onSubmit={(event) => void submit(event)}>
        <div className="space-y-3">
          {loadError ? <p className="text-sm text-[#9b5f34]" role="status">Pantry matches are unavailable. You can still create separate items.</p> : null}
          {items.length > 100 ? <p className="text-sm text-[#9b5f34]">Select up to 100 items per transfer.</p> : null}
          <button aria-controls="grocery-photo-fill" aria-expanded={showPhotoFill} className="pantry-button-secondary" disabled={busy || isReadingPhoto} onClick={() => setShowPhotoFill((open) => !open)} type="button">Use a photo</button>
          {showPhotoFill ? <div className="pantry-card" id="grocery-photo-fill">
            <PhotoPicker describedBy="grocery-photo-disclosure" disabled={busy || isReadingPhoto} emptyTitle={isReadingPhoto ? "Reading your photo…" : "Add a photo of your groceries"} id="grocery-photo" imageAlt="" imageUrl={null} label="Photo of your groceries" onSelect={(photo) => void fillFromPhoto(photo)} />
            <p className="mt-3 text-xs leading-5 text-[#6f7a71]" id="grocery-photo-disclosure">Lay out what you bought so each item is visible. The photo is sent to Google Gemini to count what it can see.</p>
          </div> : null}
          <p className={photoNote ? "text-sm font-semibold text-[#35644f]" : "sr-only"} role="status">{isReadingPhoto ? "Reading your photo…" : photoNote}</p>
          {photoError ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800" role="alert">{photoError}</p> : null}
          {rows.map((row) => {
            const matches = targets.filter((target) =>
              identifyIngredient(target.name).normalizedName === identifyIngredient(row.name).normalizedName &&
              combineCompatibleIngredientQuantities(target.quantity, target.unit, row.quantity, row.unit) !== null);
            const merging = Boolean(row.pantryItemId);
            return (
              <fieldset className="pantry-card min-w-0" disabled={busy || isReadingPhoto} key={row.lineKey}>
                <legend className="sr-only">{row.name}</legend>
                <label className="flex cursor-pointer items-center gap-3">
                  <input checked={row.included} className="size-5 shrink-0 accent-[#35644f]" onChange={(event) => updateRow(row.lineKey, { included: event.target.checked })} type="checkbox" />
                  <span className="pantry-card-title min-w-0 text-lg! [overflow-wrap:anywhere]">{row.name}</span>
                </label>
                {row.included ? (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
                    <label className="pantry-label mb-0!">Quantity
                      <input className="pantry-input mt-1.5 font-normal" maxLength={100} onChange={(event) => updateRow(row.lineKey, { quantity: event.target.value, pantryItemId: "" })} required value={row.quantity} />
                    </label>
                    <label className="pantry-label mb-0!">Unit
                      <input className="pantry-input mt-1.5 font-normal" maxLength={100} onChange={(event) => updateRow(row.lineKey, { unit: event.target.value, pantryItemId: "" })} placeholder="Optional" value={row.unit} />
                    </label>
                    {matches.length > 0 ? (
                      <label className="pantry-label col-span-2 mb-0!">Add as
                        <select className="pantry-input mt-1.5 font-normal" onChange={(event) => {
                          const target = targets.find((item) => item.id === event.target.value);
                          updateRow(row.lineKey, target ? { pantryItemId: target.id, location: target.location ?? "" } : { pantryItemId: "" });
                        }} value={row.pantryItemId}>
                          <option value="">Create separate pantry item</option>
                          {matches.map((target) => <option key={target.id} value={target.id}>Add to {target.name} ({target.quantity ?? "?"} {target.unit ?? ""}{target.location ? ` · ${target.location}` : ""}{target.expiresOn ? ` · expires ${target.expiresOn}` : ""})</option>)}
                        </select>
                      </label>
                    ) : null}
                    <label className="pantry-label mb-0!">Location
                      <select className="pantry-input mt-1.5 font-normal" disabled={merging} onChange={(event) => updateRow(row.lineKey, { location: event.target.value })} value={row.location}>
                        <option value="">No location</option>
                        {LOCATIONS.map((location) => <option key={location} value={location}>{location}</option>)}
                      </select>
                    </label>
                    <div>
                      <label className="pantry-label mb-1.5!" htmlFor={`grocery-expires-on-${row.lineKey}`}>Expiration date</label>
                      <UseByDateInput className="pantry-input" disabled={merging} id={`grocery-expires-on-${row.lineKey}`} isEstimate={!merging && row.expiresOn === null} onChange={(expiresOn) => updateRow(row.lineKey, { expiresOn })} value={transferUseBy(row, targets)} />
                    </div>
                    {merging ? <p className="col-span-2 text-xs text-[#69766c]">The existing pantry item keeps its location and expiration date.</p> : null}
                  </div>
                ) : null}
              </fieldset>
            );
          })}
          {validationError || error ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800" role="alert">{validationError ?? error}</p> : null}
          {isConfirmingDiscard ? (
            <div aria-live="polite" className="rounded-xl border border-amber-300 bg-amber-50 p-4" role="group">
              <p className="text-sm font-semibold text-[#24342b]">Discard your pantry transfer changes?</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button className="pantry-button-secondary" onClick={() => setIsConfirmingDiscard(false)} ref={keepEditingRef} type="button">Keep editing</button>
                <button className="pantry-button-destructive" onClick={onClose} type="button">Discard changes</button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="pantry-dialog-actions">
          <button className="pantry-button-primary" disabled={busy || isReadingPhoto || rows.every((row) => !row.included)} type="submit">{busy ? "Adding…" : "Add to pantry"}</button>
          <button className="pantry-button-secondary" disabled={busy} onClick={requestClose} type="button">Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
