"use client";

import { estimateUseBy } from "@pantry/shared/shelf-life";

import ActionIcon from "@/components/ActionIcon";
import DialogHeader from "@/components/DialogHeader";
import PhotoPicker, { useFilePreview } from "@/components/PhotoPicker";
import UseByDateInput from "@/components/UseByDateInput";
import { clientFetch } from "@/lib/client-cache";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { z } from "zod";

import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { preparePantryImportImage, readImageData } from "@/lib/pantry-import-image";
import { formatLocalDate } from "@/lib/week";
import { pantryExtractionSchema, pantryItemInputSchema, type PantryItemInput } from "@/schemas/pantry-item";

type DraftRow = {
  id: number;
  name: string;
  originalName: string;
  quantity: string;
  unit: string;
  originalUnit: string;
  details: Pick<PantryItemInput, "brand" | "modifiers" | "packageQuantity" | "packageUnit">;
  /** Null until someone picks or clears a date, so the estimate is used. */
  expiresOn: string | null;
  selected: boolean;
  error: string | null;
};

function rowUseBy(row: DraftRow): string {
  return row.expiresOn ?? estimateUseBy(row, formatLocalDate(new Date()));
}

const TIMEOUT_MS = 100_000;
const extractionResponseSchema = z.object({ draft: pantryExtractionSchema });

function errorMessage(payload: unknown, fallback: string) {
  if (typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string") {
    return payload.error;
  }
  return fallback;
}

export default function ExtractionPantryDialog({ onPantryItemsCreated, openRequest = 0 }: { onPantryItemsCreated: () => void; openRequest?: number }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const generationRef = useRef(0);
  const requestAbortRef = useRef<AbortController | null>(null);
  const extractingRef = useRef(false);
  const savingRef = useRef(false);
  const [image, setImage] = useState<File | null>(null);
  const imagePreview = useFilePreview(image);
  const [rows, setRows] = useState<DraftRow[] | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (isConfirmingDiscard) { keepEditingRef.current?.focus(); }
  }, [isConfirmingDiscard]);

  useEffect(() => () => {
    generationRef.current += 1;
    requestAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (openRequest > 0) {triggerRef.current?.click();}
  }, [openRequest]);

  function openDialog() {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : triggerRef.current;
    generationRef.current += 1;
    extractingRef.current = false;
    savingRef.current = false;
    setIsExtracting(false);
    setIsSaving(false);
    setImage(null);
    setRows(null);
    setError(null);
    setNotice(null);
    setIsConfirmingDiscard(false);
    setStage(null);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => fileInputRef.current?.focus());
  }

  function closeDialog(force = false) {
    if (savingRef.current) {return;}
    if (!force && (extractingRef.current || (rows !== null && rows.length > 0) || (image !== null && !notice))) {
      setIsConfirmingDiscard(true);
      return;
    }
    generationRef.current += 1;
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    extractingRef.current = false;
    setIsExtracting(false);
    setStage(null);
    dialogRef.current?.close();
  }

  function selectImage(file: File) {
    setImage(file);
    setError(null);
    setNotice(null);
  }

  async function handleExtract(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (extractingRef.current || savingRef.current) {return;}
    if (!image) {
      setError("Choose an image before continuing.");
      fileInputRef.current?.focus();
      return;
    }
    const generation = ++generationRef.current;
    const isCurrent = () => generationRef.current === generation;
    const controller = new AbortController();
    const deadline = AbortSignal.timeout(TIMEOUT_MS);
    const requestSignal = AbortSignal.any([controller.signal, deadline]);
    requestAbortRef.current = controller;
    extractingRef.current = true;
    setIsExtracting(true);
    setError(null);
    setNotice(null);
    setRows(null);
    setStage(image.size > MAX_IMAGE_BYTES ? "Preparing image..." : "Starting import...");

    try {
      let preparedImage: File;
      try {
        preparedImage = await preparePantryImportImage(image);
      } catch (imageError) {
        if (isCurrent()) {
          setError(imageError instanceof Error ? imageError.message : "Unable to prepare that image. Please choose another file.");
          fileInputRef.current?.focus();
        }
        return;
      }
      if (!isCurrent()) {return;}
      setStage("Reading image...");
      const data = await readImageData(preparedImage);
      if (!isCurrent()) {return;}
      setStage("Importing items...");
      const response = await clientFetch("/api/pantry-extractions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "image", image: { mimeType: preparedImage.type, data } }),
        signal: requestSignal,
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!isCurrent()) { return; }
      if (!response.ok) {
        setError(errorMessage(payload, "Unable to import the pantry image. Please try again."));
        return;
      }
      const parsed = extractionResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setError("The extracted pantry items were incomplete. Please try again.");
        return;
      }
      setRows(parsed.data.draft.items.map((item, index) => ({
            id: index,
            name: item.name,
            originalName: item.name,
            quantity: item.quantity ?? "",
            unit: item.unit ?? "",
            originalUnit: item.unit ?? "",
            details: {
              brand: item.brand,
              modifiers: item.modifiers,
              packageQuantity: item.packageQuantity,
              packageUnit: item.packageUnit,
            },
            expiresOn: null,
            selected: true,
            error: null,
      })));
      requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLInputElement>("#pantry-import-name-0")?.focus());
    } catch (requestError) {
      if (!isCurrent()) {return;}
      if (deadline.aborted) {
        setError("Pantry import timed out. Please try again.");
      }
      else if (!controller.signal.aborted) {
        setError(requestError instanceof Error && requestError.message.startsWith("Unable to read")
          ? requestError.message : "Unable to reach the server. Please try again.");
      }
    } finally {
      if (isCurrent()) {
        requestAbortRef.current = null;
        extractingRef.current = false;
        setIsExtracting(false);
        setStage(null);
      }
    }
  }

  function updateRow(id: number, changes: Partial<DraftRow>) {
    setRows((current) => current?.map((row) => row.id === id
      ? { ...row, ...changes, error: null } : row) ?? null);
    setNotice(null);
  }

  async function handleSave() {
    if (!rows || savingRef.current || extractingRef.current) {return;}
    const selected = rows.filter((row) => row.selected);
    if (!selected.length) {
      setError("Select at least one item to save.");
      return;
    }
    const generation = generationRef.current;
    const validationErrors = new Map<number, string>();
    const validItems = selected.flatMap((row) => {
      const sameName = row.name.trim() === row.originalName.trim();
      const sameUnit = row.unit.trim() === row.originalUnit.trim();
      const result = pantryItemInputSchema.safeParse({
        name: row.name,
        quantity: row.quantity,
        unit: row.unit,
        expiresOn: rowUseBy(row) || null,
        ...(sameName ? { brand: row.details.brand, modifiers: row.details.modifiers } : {}),
        ...(sameName && sameUnit ? {
          packageQuantity: row.details.packageQuantity,
          packageUnit: row.details.packageUnit,
        } : {}),
      });
      if (!result.success) {
        validationErrors.set(row.id, "Enter a name (up to 200 characters); quantity and unit may be up to 100 characters.");
        return [];
      }
      return [{ id: row.id, item: result.data }];
    });
    if (validationErrors.size) {
      setRows((current) => current?.map((row) => ({
        ...row,
        error: validationErrors.get(row.id) ?? row.error,
      })) ?? null);
      setError("Correct the highlighted items before saving.");
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    setError(null);
    setNotice(null);
    const savedIds = new Set<number>();
    const saveErrors = new Map<number, string>();
    try {
      for (const { id, item } of validItems) {
        try {
          const response = await clientFetch("/api/pantry-items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item),
          });
          if (response.ok) {savedIds.add(id);}
          else {
            const payload: unknown = await response.json().catch(() => null);
            saveErrors.set(id, response.status === 409
              ? "Already in your pantry. Edit or remove this item."
              : errorMessage(payload, "Unable to save this item. Please try again."));
          }
        } catch {
          saveErrors.set(id, "Unable to reach the server. Please try again.");
        }
      }
      if (generation !== generationRef.current) {return;}
      setRows((current) => current?.filter((row) => !savedIds.has(row.id)).map((row) => ({
        ...row,
        error: saveErrors.get(row.id) ?? row.error,
      })) ?? null);
      if (savedIds.size) {
        onPantryItemsCreated();
        setNotice(`${savedIds.size} ${savedIds.size === 1 ? "item" : "items"} added to your pantry.`);
      }
      if (saveErrors.size) {
        setError(`${saveErrors.size} ${saveErrors.size === 1 ? "item needs" : "items need"} attention.`);
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <>
      <button
        className="pantry-button-secondary"
        data-first-use-target="pantry"
        onClick={openDialog}
        ref={triggerRef}
        type="button"
      >
        Import from image
      </button>
      <dialog
        aria-labelledby="pantry-import-title"
        className="pantry-dialog pantry-dialog-wide"
        onCancel={(event) => { event.preventDefault(); closeDialog(); }}
        onClose={() => (returnFocusRef.current ?? triggerRef.current)?.focus()}
        ref={dialogRef}
      >
        <DialogHeader closeLabel="Close pantry import dialog" description={rows === null ? "Take a photo of your groceries and Pantry lists what it can see." : "Check each suggestion. Edit or remove items, then select the ones you want to add."} isCloseDisabled={isSaving} onClose={() => closeDialog()} title="Import pantry items" titleId="pantry-import-title" tone="pantry" />
        <div className="p-5 sm:p-7">
            {rows === null ? (
              <form className="space-y-5" onSubmit={handleExtract}>
                <div className="pantry-card">
                <PhotoPicker describedBy="pantry-import-disclosure" disabled={isExtracting} emptyTitle="Add a photo of your groceries" id="pantry-import-image" imageAlt="Your groceries" imageUrl={imagePreview} label="Pantry image" onSelect={selectImage} ref={fileInputRef} showWholePhoto />
                <p className="mt-3 text-xs leading-5 text-[#6f7a71]" id="pantry-import-disclosure">Your photo is sent to Google Gemini to find the items in it. Nothing is added until you’ve reviewed the list.</p>
                </div>
                {isExtracting && <p aria-live="polite" className="text-sm font-semibold text-[#6f7a71]">{stage ?? "Reading image..."}</p>}
                {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{error}</p>}
                <div className="pantry-dialog-actions">
                  {image ? <button className="pantry-button-primary" disabled={isExtracting} type="submit">{isExtracting ? "Importing..." : "Review items"}</button> : null}
                  <button className="pantry-button-secondary" onClick={() => closeDialog()} type="button">Cancel</button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                {rows.length === 0 && !notice && <p role="status" className="pantry-card text-sm">No items found in this image. Choose another image to try again.</p>}
                <div className="space-y-3">
                  {rows.map((row) => (
                    <div className="pantry-card" key={row.id}>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 text-sm font-bold"><input checked={row.selected} disabled={isSaving} className="size-5 accent-[#35644f]" onChange={(event) => updateRow(row.id, { selected: event.target.checked })} type="checkbox" />Add item {row.id + 1}</label>
                        <button aria-label={`Remove item ${row.id + 1}`} className="pantry-row-button pantry-row-button-danger -my-2" disabled={isSaving} onClick={() => setRows((current) => current?.filter((item) => item.id !== row.id) ?? null)} type="button"><ActionIcon action="delete" className="size-5" /></button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
                        <label className="pantry-label mb-0!" htmlFor={`pantry-import-name-${row.id}`}>Name<input className="pantry-input mt-1.5 font-normal" disabled={isSaving} id={`pantry-import-name-${row.id}`} maxLength={200} onChange={(event) => updateRow(row.id, { name: event.target.value })} value={row.name} /></label>
                        <label className="pantry-label mb-0!" htmlFor={`pantry-import-quantity-${row.id}`}>Quantity<input className="pantry-input mt-1.5 font-normal" disabled={isSaving} id={`pantry-import-quantity-${row.id}`} maxLength={100} onChange={(event) => updateRow(row.id, { quantity: event.target.value })} value={row.quantity} /></label>
                        <label className="pantry-label mb-0!" htmlFor={`pantry-import-unit-${row.id}`}>Unit<input className="pantry-input mt-1.5 font-normal" disabled={isSaving} id={`pantry-import-unit-${row.id}`} maxLength={100} onChange={(event) => updateRow(row.id, { unit: event.target.value })} value={row.unit} /></label>
                      </div>
                      <div className="mt-3">
                        <label className="pantry-label mb-1.5!" htmlFor={`pantry-import-expires-on-${row.id}`}>Expiration date</label>
                        <UseByDateInput className="pantry-input" disabled={isSaving} id={`pantry-import-expires-on-${row.id}`} isEstimate={row.expiresOn === null} onChange={(expiresOn) => updateRow(row.id, { expiresOn })} value={rowUseBy(row)} />
                      </div>
                      {row.error && <p role="alert" className="mt-2 text-sm text-red-700">{row.error}</p>}
                    </div>
                  ))}
                </div>
                {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{error}</p>}
                {notice && <p role="status" className="rounded-xl border border-[#d9e7d9] bg-[#f2f7f1] px-4 py-3 text-sm font-semibold text-[#35644f]">{notice}</p>}
                <div className="pantry-dialog-actions">
                  <button className="pantry-button-primary" disabled={isSaving || rows.length === 0 || !rows.some((row) => row.selected)} onClick={() => void handleSave()} type="button">{isSaving ? "Saving..." : "Save selected items"}</button>
                  <button className="pantry-button-secondary" disabled={isSaving} onClick={() => { setRows(null); setImage(null); setError(null); setNotice(null); requestAnimationFrame(() => fileInputRef.current?.focus()); }} type="button">Choose another photo</button>
                </div>
              </div>
            )}
            {isConfirmingDiscard ? <div aria-live="polite" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4" role="group"><p className="text-sm font-semibold text-[#24342b]">Discard this pantry import?</p><div className="mt-3 flex flex-wrap gap-3"><button className="pantry-button-secondary" onClick={() => setIsConfirmingDiscard(false)} ref={keepEditingRef} type="button">Keep editing</button><button className="pantry-button-destructive" onClick={() => closeDialog(true)} type="button">Discard changes</button></div></div> : null}
        </div>
      </dialog>
    </>
  );
}
