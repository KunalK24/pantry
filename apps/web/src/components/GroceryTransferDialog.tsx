"use client";

import { matchPhotoAmounts, photoFillNote } from "@pantry/shared/photo-amounts";

import { clientFetch } from "@/lib/client-cache";
import { combineCompatibleIngredientQuantities, isPositiveIngredientQuantity } from "@/lib/grocery-list";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { readPantryPhoto } from "@/lib/pantry-photo";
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
  expiresOn: string;
  pantryItemId: string;
};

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
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoRequestRef = useRef<AbortController | null>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const [rows, setRows] = useState<TransferRow[]>(() => items.map((item, index) => ({
    ...item, included: index < 100 && !item.isCheck && isPositiveIngredientQuantity(item.quantity), location: "Pantry", expiresOn: "", pantryItemId: "",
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
      expiresOn: row.expiresOn || null,
      action: row.pantryItemId ? "merge" : "create",
      ...(row.pantryItemId ? { pantryItemId: row.pantryItemId } : {}),
    })));
  }

  return (
    <dialog
      aria-labelledby="grocery-transfer-title"
      className="pantry-dialog"
      onCancel={(event) => {
        // Closing the photo picker without a choice also sends a cancel event up from the file input.
        if (event.target !== event.currentTarget) { return; }
        event.preventDefault();
        requestClose();
      }}
      ref={dialogRef}
    >
      <form className="p-4 sm:p-7" onSubmit={(event) => void submit(event)}>
        <div className="mb-6 flex items-start justify-between gap-4 border-b border-[#e5e1d8] pb-4">
          <div>
            <h2 className="[font-family:Georgia,serif] text-xl font-bold text-[#24342b] sm:text-2xl" id="grocery-transfer-title">Add purchased items to pantry</h2>
            <p className="mt-1 text-sm leading-6 text-[#6f7a71]">Review amounts and storage details before adding them.</p>
          </div>
          <button className="pantry-dialog-close" disabled={busy} onClick={requestClose} type="button">Close</button>
        </div>

        <div className="space-y-3">
          {loadError ? <p className="text-sm text-[#9b5f34]" role="status">Pantry matches are unavailable. You can still create separate items.</p> : null}
          {items.length > 100 ? <p className="text-sm text-[#9b5f34]">Select up to 100 items per transfer.</p> : null}
          <button aria-controls="grocery-photo-fill" aria-expanded={showPhotoFill} className="pantry-button-secondary" disabled={busy || isReadingPhoto} onClick={() => setShowPhotoFill((open) => !open)} type="button">Use a photo</button>
          {showPhotoFill ? <div className="rounded-xl bg-[#f4f6f1] p-3 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:p-4" id="grocery-photo-fill">
            <div>
              <p className="text-sm leading-6 text-[#6f7a71]">Lay out what you bought so each item is visible. The photo is sent to Google Gemini to count what it can see.</p>
            </div>
            <input
              accept="image/jpeg,image/png,image/webp"
              aria-label="Photo of your groceries"
              className="hidden"
              onChange={(event) => {
                const photo = event.target.files?.[0];
                // Cleared so the same photo can be chosen again.
                event.target.value = "";
                if (photo) { void fillFromPhoto(photo); }
              }}
              ref={photoInputRef}
              type="file"
            />
            <button className="pantry-button-secondary mt-3 shrink-0 sm:mt-0" disabled={busy || isReadingPhoto} onClick={() => photoInputRef.current?.click()} type="button">{isReadingPhoto ? "Reading photo…" : "Add photo"}</button>
          </div> : null}
          <p className={photoNote ? "text-sm font-semibold text-[#35644f]" : "sr-only"} role="status">{isReadingPhoto ? "Reading your photo…" : photoNote}</p>
          {photoError ? <p className="text-sm font-semibold text-red-800" role="alert">{photoError}</p> : null}
          {rows.map((row) => {
            const matches = targets.filter((target) =>
              identifyIngredient(target.name).normalizedName === identifyIngredient(row.name).normalizedName &&
              combineCompatibleIngredientQuantities(target.quantity, target.unit, row.quantity, row.unit) !== null);
            const merging = Boolean(row.pantryItemId);
            return (
              <fieldset className="rounded-xl border border-[#ded9cf] bg-white p-3 sm:p-4" disabled={busy || isReadingPhoto} key={row.lineKey}>
                <legend className="sr-only">{row.name}</legend>
                <label className="flex cursor-pointer items-start gap-3 text-sm font-bold text-[#24342b]">
                  <input checked={row.included} className="mt-0.5 h-5 w-5 shrink-0 accent-[#35644f]" onChange={(event) => updateRow(row.lineKey, { included: event.target.checked })} type="checkbox" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{row.name}</span>
                </label>
                {row.included ? (
                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#e5e1d8] pt-3 sm:mt-4 sm:gap-4 sm:pt-4">
                    <label className="text-sm font-bold text-[#334238]">Quantity
                      <input className="mt-1 min-h-11 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-base font-normal sm:text-sm text-[#24342b] outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15" maxLength={100} onChange={(event) => updateRow(row.lineKey, { quantity: event.target.value, pantryItemId: "" })} required value={row.quantity} />
                    </label>
                    <label className="text-sm font-bold text-[#334238]">Unit
                      <input className="mt-1 min-h-11 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-base font-normal sm:text-sm text-[#24342b] outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15" maxLength={100} onChange={(event) => updateRow(row.lineKey, { unit: event.target.value, pantryItemId: "" })} placeholder="Optional" value={row.unit} />
                    </label>
                    {matches.length > 0 ? (
                      <label className="col-span-2 text-sm font-bold text-[#334238]">Add as
                        <select className="mt-1 min-h-11 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-base font-normal sm:text-sm text-[#24342b] outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15" onChange={(event) => {
                          const target = targets.find((item) => item.id === event.target.value);
                          updateRow(row.lineKey, target ? { pantryItemId: target.id, location: target.location ?? "", expiresOn: target.expiresOn ?? "" } : { pantryItemId: "" });
                        }} value={row.pantryItemId}>
                          <option value="">Create separate pantry item</option>
                          {matches.map((target) => <option key={target.id} value={target.id}>Add to {target.name} ({target.quantity ?? "?"} {target.unit ?? ""}{target.location ? ` · ${target.location}` : ""}{target.expiresOn ? ` · expires ${target.expiresOn}` : ""})</option>)}
                        </select>
                      </label>
                    ) : null}
                    <label className="text-sm font-bold text-[#334238]">Location
                      <select className="mt-1 min-h-11 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-base font-normal sm:text-sm text-[#24342b] outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:opacity-60" disabled={merging} onChange={(event) => updateRow(row.lineKey, { location: event.target.value })} value={row.location}>
                        <option value="">No location</option>
                        {LOCATIONS.map((location) => <option key={location} value={location}>{location}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-bold text-[#334238]">Expiration date
                      <input className="mt-1 min-h-11 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-base font-normal sm:text-sm text-[#24342b] outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:opacity-60" disabled={merging} onChange={(event) => updateRow(row.lineKey, { expiresOn: event.target.value })} type="date" value={row.expiresOn} />
                    </label>
                    {merging ? <p className="col-span-2 text-xs text-[#69766c]">The existing pantry item keeps its location and expiration date.</p> : null}
                  </div>
                ) : null}
              </fieldset>
            );
          })}
          {validationError || error ? <p className="text-sm font-semibold text-red-800" role="alert">{validationError ?? error}</p> : null}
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

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#e5e1d8] pt-4 sm:flex sm:flex-wrap sm:justify-end">
          <button className="pantry-button-secondary" disabled={busy} onClick={requestClose} type="button">Cancel</button>
          <button className="pantry-button-primary" disabled={busy || isReadingPhoto || rows.every((row) => !row.included)} type="submit">{busy ? "Adding…" : "Add to pantry"}</button>
        </div>
      </form>
    </dialog>
  );
}
