"use client";

import {
  groupReceiptRows, isRowUncertain, MAX_RECEIPT_PHOTOS, printedLineText, receiptAmountText, receiptPantryMatchText, receiptRowError,
  receiptRowNote, receiptSavedText, receiptText, receiptTicks, rowLocation, rowPantryTarget, rowUseBy,
  type ReceiptRow, type ReceiptSaveResult,
} from "@pantry/shared/receipt";
import { useEffect, useRef, useState, type ReactNode } from "react";

import ActionIcon from "@/components/ActionIcon";
import ChoiceWithCustomField from "@/components/ChoiceWithCustomField";
import DialogHeader from "@/components/DialogHeader";
import { PANTRY_LOCATIONS, PANTRY_UNITS } from "@/components/PantryItemForm";
import PhotoPicker, { useFilePreview } from "@/components/PhotoPicker";
import ReceiptPhotoDialog from "@/components/ReceiptPhotoDialog";
import UseByDateInput from "@/components/UseByDateInput";
import { useReceiptReview, type ReceiptReview } from "@/hooks/useReceiptReview";
import { scanReceipt } from "@/lib/receipt-api";
import { formatLocalDate } from "@/lib/week";

const SIZE_UNITS = ["oz", "g", "lb", "kg", "fl oz", "ml", "l"];
const errorClasses = "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800";
const textButton = "min-h-9 rounded-lg px-2 text-sm font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00.000Z`));
}

function PhotoThumbnail({ photo, position, disabled, onRemove }: { photo: File; position: number; disabled: boolean; onRemove: () => void }) {
  const preview = useFilePreview(photo);
  return (
    <li className="relative w-28 overflow-hidden rounded-2xl border border-[#e5e1d8] bg-[#f4ead0]">
      {preview ? <img alt={`Receipt photo ${position}`} className="h-40 w-full object-cover object-top" src={preview} /> : <div className="h-40" />}
      <button aria-label={`Remove photo ${position}`} className="pantry-row-button pantry-row-button-danger absolute right-1 top-1 bg-white!" disabled={disabled} onClick={onRemove} type="button"><ActionIcon action="delete" className="size-5" /></button>
    </li>
  );
}

function RowDetails({ row, review }: { row: ReceiptRow; review: ReceiptReview }) {
  const id = `receipt-${row.id}`;
  const today = formatLocalDate(new Date());
  const target = rowPantryTarget(row, review.matches);
  const options = review.matches?.rows.find((match) => match.id === row.id)?.pantry ?? [];
  const change = (update: Partial<ReceiptRow>) => review.change(row.id, update);
  return (
    <div className="mt-3 grid grid-cols-2 gap-3 rounded-[1.25rem] bg-[#f4f6f1] p-4" id={`${id}-details`}>
      <label className="pantry-label mb-0!">Quantity
        <input className="pantry-input mt-1.5 font-normal" maxLength={100} onChange={(event) => change({ quantity: event.target.value })} value={row.quantity} />
      </label>
      <div>
        <label className="pantry-label mb-1.5!" htmlFor={`${id}-unit`}>Unit</label>
        <ChoiceWithCustomField className="pantry-input" customPlaceholder="sprigs" id={`${id}-unit`} maxLength={100} name="unit" noneLabel="No unit" onChange={(unit) => change({ unit })} options={PANTRY_UNITS} value={row.unit} />
      </div>
      <label className="pantry-label mb-0!">Size of each
        <input className="pantry-input mt-1.5 font-normal" inputMode="decimal" maxLength={20} onChange={(event) => change({ packageQuantity: event.target.value })} placeholder="16" value={row.packageQuantity} />
      </label>
      <label className="pantry-label mb-0!">Size unit
        <select className="pantry-input mt-1.5 font-normal" onChange={(event) => change({ packageUnit: event.target.value })} value={row.packageUnit}>
          <option value="">No size</option>
          {SIZE_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
        </select>
      </label>
      {options.length ? (
        <label className="pantry-label col-span-2 mb-0!">Already in your pantry
          <select className="pantry-input mt-1.5 font-normal" onChange={(event) => change({ pantryItemId: event.target.value })} value={target?.id ?? ""}>
            <option value="">Add as a new item</option>
            {options.map((match) => <option key={match.id} value={match.id}>{receiptPantryMatchText(match)}</option>)}
          </select>
        </label>
      ) : null}
      {target ? <p className="col-span-2 text-xs leading-5 text-[#69766c]">The existing pantry item keeps its location and expiration date.</p> : (
        <>
          <div className="col-span-2 sm:col-span-1">
            <label className="pantry-label mb-1.5!" htmlFor={`${id}-location`}>Location</label>
            <ChoiceWithCustomField className="pantry-input" customPlaceholder="Garage shelf" id={`${id}-location`} maxLength={60} name="location" noneLabel="No location" onChange={(location) => change({ location })} options={PANTRY_LOCATIONS} value={rowLocation(row)} />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="pantry-label mb-1.5!" htmlFor={`${id}-use-by`}>Expiration date</label>
            <UseByDateInput className="pantry-input" id={`${id}-use-by`} isEstimate={row.expiresOn === null} onChange={(expiresOn) => change({ expiresOn })} value={rowUseBy(row, today)} />
          </div>
        </>
      )}
    </div>
  );
}

function ReceiptLineRow({ row, review }: { row: ReceiptRow; review: ReceiptReview }) {
  const [isOpen, setIsOpen] = useState(false);
  const isUncertain = isRowUncertain(row);
  const note = receiptRowNote(row);
  const target = rowPantryTarget(row, review.matches);
  const useBy = rowUseBy(row, formatLocalDate(new Date()));
  const printed = printedLineText(row.line) || "a line with no wording";
  const problem = review.showErrors && row.selected ? receiptRowError(row) : null;
  const summary = [
    receiptAmountText(row),
    ...(target ? [receiptPantryMatchText(target)] : [rowLocation(row) || "No location", useBy ? `Use by ${formatDate(useBy)}` : null]),
  ].filter(Boolean).join(" · ");
  return (
    <li className={`px-4 py-2.5 sm:px-5 ${isUncertain ? "bg-[#fff7e9]" : ""}`}>
      <div className="flex items-start gap-3">
        <input aria-label={`Add ${row.name || printed}`} checked={row.selected} className="mt-3 size-5 shrink-0 accent-[#35644f]" onChange={(event) => review.change(row.id, { selected: event.target.checked })} type="checkbox" />
        <div className="min-w-0 flex-1">
          <input aria-describedby={`receipt-${row.id}-printed`} aria-invalid={problem ? true : undefined} aria-label={`Name for ${printed}`} className={`pantry-input min-h-11! py-1.5! [font-family:Georgia,serif] text-lg! font-bold ${row.selected ? "" : "opacity-60"}`} maxLength={200} onChange={(event) => review.change(row.id, { name: event.target.value })} placeholder="What is this?" value={row.name} />
          <p className="mt-1.5 text-xs leading-5 text-[#6f7a71] [overflow-wrap:anywhere]" id={`receipt-${row.id}-printed`}>Receipt: <span className="font-mono">{printed}</span></p>
          {note ? (
            <p className={`flex flex-wrap items-center gap-x-2 text-sm font-semibold ${isUncertain ? "text-[#7a4f16]" : "text-[#6f7a71]"}`}>
              {note}
              {isUncertain && row.line.kind === "food" ? <button className={textButton} onClick={() => review.change(row.id, { isConfirmed: true })} type="button">{receiptText.looksRight}</button> : null}
            </p>
          ) : null}
          {row.selected ? (
            <p className="flex items-center justify-between gap-x-2 text-sm text-[#526354]">
              <span className="min-w-0">{summary}</span>
              <button aria-controls={`receipt-${row.id}-details`} aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "Edit"} details for ${row.name || printed}`} className={textButton} onClick={() => setIsOpen((open) => !open)} type="button">{isOpen ? "Hide" : "Edit"}</button>
            </p>
          ) : null}
          {problem ? <p className="text-sm font-semibold text-red-700" role="alert">{problem}</p> : null}
          {isOpen && row.selected ? <RowDetails review={review} row={row} /> : null}
        </div>
      </div>
    </li>
  );
}

function RowGroup({ title, hint, rows, review }: { title: string; hint?: ReactNode; rows: ReceiptRow[]; review: ReceiptReview }) {
  if (!rows.length) { return null; }
  return (
    <section>
      <h3 className="pantry-card-title">{title} <span className="text-base font-semibold text-[#6f7a71]">({rows.length})</span></h3>
      {hint ? <p className="mt-1 text-sm text-[#69766c]">{hint}</p> : null}
      <ul className="mt-3 divide-y divide-[#ebe7dd] overflow-hidden rounded-[1.5rem] border border-[#e5e1d8] bg-white">
        {rows.map((row) => <ReceiptLineRow key={row.id} review={review} row={row} />)}
      </ul>
    </section>
  );
}

/** Photograph a receipt, check what it says, and add the food to the pantry. Mount it to open it. */
export default function ReceiptScanDialog({ groceryListId, onClose, onSaved }: {
  /** The list to tick off. Without one, the latest list is used. */
  groceryListId?: string;
  onClose: () => void;
  onSaved: (result: ReceiptSaveResult) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const nextPhotoId = useRef(0);
  const [photos, setPhotos] = useState<{ id: number; file: File }[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ReceiptSaveResult | null>(null);
  const [isLeftOutOpen, setIsLeftOutOpen] = useState(false);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);
  const review = useReceiptReview(groceryListId, (result) => { setPhotos([]); setSaved(result); onSaved(result); });

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      requestRef.current?.abort();
      if (opener instanceof HTMLElement) { opener.focus(); }
    };
  }, []);

  useEffect(() => {
    if (isConfirmingDiscard) { keepEditingRef.current?.focus(); }
  }, [isConfirmingDiscard]);

  function requestClose() {
    if (review.isSaving) { return; }
    if (review.isReviewing || isReading || photos.length) { setIsConfirmingDiscard(true); return; }
    onClose();
  }

  async function read() {
    if (requestRef.current || !photos.length) { return; }
    const request = new AbortController();
    requestRef.current = request;
    setIsReading(true);
    setReadError(null);
    try {
      const scan = await scanReceipt(photos.map(({ file }) => file), request.signal);
      if (request.signal.aborted) { return; }
      if (!scan.lines.length) { setReadError(receiptText.nothingRead); return; }
      review.start(scan);
      // With nothing to add, what was left out is the only thing to look at.
      setIsLeftOutOpen(scan.lines.every((line) => line.kind === "leftOut"));
      if (dialogRef.current) { dialogRef.current.scrollTop = 0; }
    } catch (caught) {
      if (!request.signal.aborted) { setReadError(caught instanceof Error ? caught.message : receiptText.nothingRead); }
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) { setIsReading(false); }
    }
  }

  const groups = groupReceiptRows(review.rows);
  const selectedCount = review.rows.filter((row) => row.selected).length;
  const ticks = receiptTicks(review.rows, review.matches);

  return (
    <dialog aria-labelledby="receipt-scan-title" className="pantry-dialog pantry-dialog-wide" onCancel={(event) => { event.preventDefault(); requestClose(); }} ref={dialogRef}>
      <DialogHeader
        closeLabel="Close receipt scan"
        description={review.isReviewing ? receiptText.reviewHint : saved ? undefined : receiptText.intro}
        isCloseDisabled={review.isSaving}
        onClose={requestClose}
        title={review.isReviewing && review.store ? `${review.store} receipt` : receiptText.title}
        titleId="receipt-scan-title"
        tone={groceryListId ? "groceries" : "pantry"}
      />
      <div className="space-y-5 p-5 sm:p-7">
        {saved ? (
          <>
            <p className="rounded-xl border border-[#d9e7d9] bg-[#f2f7f1] px-4 py-3 text-sm font-semibold text-[#35644f]" role="status">{receiptSavedText(saved)}</p>
            <div className="pantry-dialog-actions">
              <button className="pantry-button-primary" onClick={onClose} type="button">Done</button>
              <button className="pantry-button-secondary" onClick={() => setSaved(null)} type="button">{receiptText.rescan}</button>
            </div>
          </>
        ) : review.isReviewing ? (
          <>
            <fieldset className="min-w-0 space-y-6" disabled={review.isSaving}>
              <legend className="sr-only">Items on this receipt</legend>
              {groups.check.length + groups.ready.length === 0 ? <p className="pantry-card text-sm" role="status">{receiptText.noFood}</p> : null}
              <RowGroup review={review} rows={groups.check} title={receiptText.checkTitle} />
              <RowGroup review={review} rows={groups.ready} title={receiptText.readyTitle} />
              {groups.leftOut.length ? (
                <details className="pantry-more" onToggle={(event) => setIsLeftOutOpen(event.currentTarget.open)} open={isLeftOutOpen}>
                  <summary>{receiptText.leftOutTitle} ({groups.leftOut.length})</summary>
                  <p className="mt-2 text-sm text-[#69766c]">{receiptText.leftOutHint}</p>
                  <ul className="mt-3 divide-y divide-[#ebe7dd] overflow-hidden rounded-[1.5rem] border border-[#e5e1d8] bg-white">
                    {groups.leftOut.map((row) => <ReceiptLineRow key={row.id} review={review} row={row} />)}
                  </ul>
                </details>
              ) : null}
              {ticks.length && review.matches?.list ? (
                <label className="pantry-card flex cursor-pointer items-start gap-3">
                  <input checked={review.isTickingOff} className="mt-0.5 size-5 shrink-0 accent-[#35644f]" onChange={(event) => review.setIsTickingOff(event.target.checked)} role="switch" type="checkbox" />
                  <span className="min-w-0 text-sm leading-6"><span className="block font-bold text-[#24342b]">{receiptText.tickOff(review.matches.list.name)}</span><span className="text-[#69766c]">{ticks.map(({ name }) => name).join(", ")}</span></span>
                </label>
              ) : null}
            </fieldset>
            {review.error ? <p className={errorClasses} role="alert">{review.error}</p> : null}
            <div className="pantry-dialog-actions">
              <button className="pantry-button-primary" disabled={review.isSaving || !selectedCount} onClick={() => void review.save()} type="button">{review.isSaving ? "Adding…" : receiptText.addLabel(selectedCount)}</button>
              {photos.length ? <button className="pantry-button-secondary" onClick={() => setIsPhotoOpen(true)} type="button">{receiptText.seePhotos(photos.length)}</button> : null}
              {/* A phone has room for two. Close is at the top. */}
              <button className="pantry-button-secondary max-sm:hidden!" disabled={review.isSaving} onClick={requestClose} type="button">Cancel</button>
            </div>
          </>
        ) : (
          <>
            <div className="pantry-card space-y-4">
              {photos.length ? (
                <ol className="flex flex-wrap gap-3">
                  {photos.map(({ id, file }, index) => <PhotoThumbnail disabled={isReading} key={id} onRemove={() => { setPhotos((current) => current.filter((photo) => photo.id !== id)); setReadError(null); }} photo={file} position={index + 1} />)}
                </ol>
              ) : null}
              {photos.length < MAX_RECEIPT_PHOTOS ? (
                <PhotoPicker describedBy="receipt-disclosure" disabled={isReading} emptyTitle={photos.length ? receiptText.addPhoto : "Add a photo of your receipt"} id="receipt-photo" imageAlt="" imageUrl={null} label={photos.length ? receiptText.addPhoto : "Receipt photo"} onSelect={(file) => { nextPhotoId.current += 1; const id = nextPhotoId.current; setPhotos((current) => [...current, { id, file }]); setReadError(null); }} />
              ) : null}
              <p className="text-xs leading-5 text-[#6f7a71]" id="receipt-disclosure">{receiptText.disclosure}</p>
            </div>
            <p className={isReading ? "text-sm font-semibold text-[#35644f]" : "sr-only"} role="status">{isReading ? receiptText.reading : ""}</p>
            {readError ? <p className={errorClasses} role="alert">{readError}</p> : null}
            <div className="pantry-dialog-actions">
              {photos.length ? <button className="pantry-button-primary" disabled={isReading} onClick={() => void read()} type="button">{isReading ? "Reading…" : receiptText.read}</button> : null}
              <button className="pantry-button-secondary" onClick={requestClose} type="button">Cancel</button>
            </div>
          </>
        )}
        {isConfirmingDiscard ? (
          <div aria-live="polite" className="rounded-xl border border-amber-300 bg-amber-50 p-4" role="group">
            <p className="text-sm font-semibold text-[#24342b]">{receiptText.discardTitle} {receiptText.discardHint}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button className="pantry-button-secondary" onClick={() => setIsConfirmingDiscard(false)} ref={keepEditingRef} type="button">Keep editing</button>
              <button className="pantry-button-destructive" onClick={onClose} type="button">Discard changes</button>
            </div>
          </div>
        ) : null}
      </div>
      {isPhotoOpen ? <ReceiptPhotoDialog onClose={() => setIsPhotoOpen(false)} photos={photos} tone={groceryListId ? "groceries" : "pantry"} /> : null}
    </dialog>
  );
}
