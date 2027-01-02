"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import DialogHeader from "@/components/DialogHeader";
import { clientFetch, invalidateClientCache } from "@/lib/client-cache";
import type { CookingPreviewItem } from "@/lib/cooking";
import type { MealSlot } from "@/lib/meal-slots";

export type PlannedMealToCook = { date: string; mealSlot: MealSlot | null; plannedServings: number | null };

type CookingPreview = {
  cookedMealId: string;
  servings: number | null;
  plannedMeal: { date: string; mealSlot: MealSlot | null } | null;
  items: CookingPreviewItem[];
  missingNames: string[];
};

function isCookingPreview(value: unknown): value is CookingPreview {
  return typeof value === "object" && value !== null &&
    "cookedMealId" in value && typeof value.cookedMealId === "string" &&
    "servings" in value && (value.servings === null || typeof value.servings === "number") &&
    "plannedMeal" in value && typeof value.plannedMeal === "object" &&
    "items" in value && Array.isArray(value.items) &&
    value.items.every((item) => typeof item === "object" && item !== null &&
      "pantryItemId" in item && "name" in item && "remaining" in item) &&
    "missingNames" in value && Array.isArray(value.missingNames);
}

function formatAmount(quantity: string | null, unit: string | null): string {
  return [quantity, unit].filter(Boolean).join(" ") || "some";
}

async function readError(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null);
  const details = typeof payload === "object" && payload !== null ? payload : {};
  return {
    message: "error" in details && typeof details.error === "string" ? details.error : fallback,
    code: "code" in details ? details.code : null,
  };
}

/** A recipe, or a planned meal that has none. */
export type MealToCook = { recipeId: string; simpleMealId?: undefined } | { simpleMealId: string; recipeId?: undefined };

export default function CookMealDialog({
  recipeId,
  simpleMealId,
  name,
  today,
  plannedMeal,
  onClose,
  onCooked,
}: MealToCook & {
  name: string;
  today: string;
  plannedMeal: PlannedMealToCook | null;
  onClose: () => void;
  onCooked: (cookedMealId: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewPath = simpleMealId ? `/api/simple-meals/${simpleMealId}/cook-preview` : `/api/recipes/${recipeId}/cook-preview`;
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const [servings, setServings] = useState(plannedMeal?.plannedServings ?? null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [preview, setPreview] = useState<CookingPreview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  /** Amounts left, keyed by pantry item. Items missing from this map keep their stock. */
  const [remaining, setRemaining] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (isConfirmingDiscard) { keepEditingRef.current?.focus(); }
  }, [isConfirmingDiscard]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ date: today, ...(servings ? { servings: String(servings) } : {}) });

    async function loadPreview() {
      try {
        const response = await clientFetch(`${previewPath}?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok || !isCookingPreview(payload)) {
          throw new Error("Unable to check your pantry.");
        }
        setPreview(payload);
        setRemaining(Object.fromEntries(payload.items.flatMap((item) =>
          item.remaining ? [[item.pantryItemId, item.remaining.quantity]] : [])));
        setIsLoading(false);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setPreview(null);
        setIsLoading(false);
        setError("Unable to check your pantry. Please try again.");
      }
    }

    void loadPreview();
    return () => controller.abort();
  }, [previewPath, requestNumber, servings, today]);

  function changeServings(next: number) {
    setIsLoading(true);
    setError(null);
    setServings(next);
  }

  function reloadPreview() {
    setIsLoading(true);
    setRequestNumber((current) => current + 1);
  }

  function setAmountLeft(pantryItemId: string, quantity: string | null) {
    setIsDirty(true);
    setError(null);
    setRemaining((current) => {
      const next = { ...current };
      if (quantity === null) {
        delete next[pantryItemId];
      } else {
        next[pantryItemId] = quantity;
      }
      return next;
    });
  }

  function requestClose() {
    if (isSaving) { return; }
    if (isDirty) { setIsConfirmingDiscard(true); return; }
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || isLoading || isSaving) { return; }
    setIsSaving(true);
    setError(null);
    try {
      const response = await clientFetch("/api/cooked-meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: preview.cookedMealId,
          recipeId,
          simpleMealId,
          servings: preview.servings,
          plannedMeal: plannedMeal ? { date: plannedMeal.date, mealSlot: plannedMeal.mealSlot } : preview.plannedMeal,
          items: preview.items.flatMap((item) => {
            const quantity = remaining[item.pantryItemId];
            return quantity === undefined ? [] : [{
              pantryItemId: item.pantryItemId,
              expectedQuantity: item.quantity,
              expectedUnit: item.unit,
              quantity: quantity.trim(),
              unit: item.remaining?.unit ?? item.unit,
            }];
          }),
        }),
      });
      if (response.ok) {
        onCooked(preview.cookedMealId);
        return;
      }
      const failure = await readError(response, "Unable to update your pantry. Please try again.");
      setError(failure.message);
      if (failure.code === "PANTRY_CHANGED") {
        invalidateClientCache(["/api/pantry-items", "/api/recipe-recommendations"]);
        reloadPreview();
      }
    } catch {
      setError("Unable to update your pantry. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const isBusy = isLoading || isSaving;
  const hasChanges = Object.keys(remaining).length > 0;

  return (
    <dialog
      aria-labelledby="cook-meal-title"
      className="pantry-dialog pantry-dialog-compact text-left"
      onCancel={(event) => { event.preventDefault(); requestClose(); }}
      ref={dialogRef}
    >
      <DialogHeader description="Check what’s left, then update your pantry." isCloseDisabled={isSaving} onClose={requestClose} title={simpleMealId ? name : `Cooked ${name}`} titleId="cook-meal-title" tone="planner" />
      <form className="p-5 sm:p-7" onSubmit={(event) => void submit(event)}>
        {preview?.servings ? (
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-[#334238]" id="cook-servings-label">Servings cooked</span>
            <div aria-labelledby="cook-servings-label" className="flex items-center gap-2" role="group">
              <button aria-label="Fewer servings" className="pantry-button-secondary min-w-11" disabled={isBusy || preview.servings <= 1} onClick={() => changeServings((preview.servings ?? 2) - 1)} type="button">−</button>
              <span aria-live="polite" className="min-w-8 text-center font-bold text-[#24342b]">{preview.servings}</span>
              <button aria-label="More servings" className="pantry-button-secondary min-w-11" disabled={isBusy || preview.servings >= 10_000} onClick={() => changeServings((preview.servings ?? 0) + 1)} type="button">+</button>
            </div>
          </div>
        ) : null}

        {!preview && isLoading ? <p className="pantry-loading" role="status">Checking your pantry...</p> : null}
        {preview ? (
          <ul className="divide-y divide-[#e5e1d8] rounded-xl border border-[#ded9cf] bg-white empty:hidden">
            {preview.items.map((item) => {
              const quantity = remaining[item.pantryItemId];
              return (
                <li className="flex flex-wrap items-center justify-between gap-3 p-4" key={item.pantryItemId}>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#24342b] [overflow-wrap:anywhere]">{item.name}</p>
                    <p className="text-sm text-[#69766c]">{item.remaining ? "Had" : "You have"} {formatAmount(item.quantity, item.unit)}</p>
                  </div>
                  {item.remaining ? (
                    <label className="flex items-center gap-2 text-sm font-bold text-[#334238]">Left
                      <input aria-label={`${item.name} left`} className="min-h-11 w-24 rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-right text-sm font-normal text-[#24342b] outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15" disabled={isBusy} maxLength={100} onChange={(event) => setAmountLeft(item.pantryItemId, event.target.value)} required value={quantity ?? ""} />
                      {item.remaining.unit ? <span className="font-normal">{item.remaining.unit}</span> : null}
                    </label>
                  ) : (
                    <div aria-label={`${item.name} stock`} className="flex gap-2" role="group">
                      {[{ label: "Still have some", value: null }, { label: "Used it up", value: "0" }].map((option) => {
                        const isSelected = (quantity ?? null) === option.value;
                        return <button aria-pressed={isSelected} className={`min-h-11 rounded-xl border px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] ${isSelected ? "border-[#35644f] bg-[#e8f0e8] text-[#24342b]" : "border-[#d8d3c8] bg-white text-[#69766c]"}`} disabled={isBusy} key={option.label} onClick={() => setAmountLeft(item.pantryItemId, option.value)} type="button">{option.label}</button>;
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {preview?.missingNames.length ? <p className="mt-3 text-sm leading-6 text-[#69766c]">Not in your pantry: {preview.missingNames.join(", ")}</p> : null}
        {error ? <p className="mt-4 text-sm font-semibold text-red-800" role="alert">{error}{!preview && !isLoading ? <> <button className="underline" onClick={() => { setError(null); reloadPreview(); }} type="button">Try again</button></> : null}</p> : null}
        {isConfirmingDiscard ? (
          <div aria-live="polite" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4" role="group">
            <p className="text-sm font-semibold text-[#24342b]">Close without updating your pantry?</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button className="pantry-button-secondary" onClick={() => setIsConfirmingDiscard(false)} ref={keepEditingRef} type="button">Keep editing</button>
              <button className="pantry-button-destructive" onClick={onClose} type="button">Discard changes</button>
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[#e5e1d8] pt-4">
          <button className="pantry-button-secondary" disabled={isSaving} onClick={requestClose} type="button">Cancel</button>
          <button className="pantry-button-primary" disabled={!preview || isBusy} type="submit">{isSaving ? "Updating…" : hasChanges ? "Update pantry" : simpleMealId ? "Mark as done" : "Mark as cooked"}</button>
        </div>
      </form>
    </dialog>
  );
}
