"use client";

import { useState } from "react";

import CookMealDialog, { type MealToCook, type PlannedMealToCook } from "@/components/CookMealDialog";
import { clientFetch } from "@/lib/client-cache";
import { formatLocalDate } from "@/lib/week";

/** "Mark as cooked", its review dialog, and Undo. A meal without a recipe is "done" instead, since it may not be cooked. */
export default function CookedMealAction({
  name,
  plannedMeal = null,
  hasNothingToCheck = false,
  initialCookedMealId = null,
  onPantryChange,
  fullWidth = false,
  ...meal
}: MealToCook & {
  name: string;
  plannedMeal?: PlannedMealToCook | null;
  initialCookedMealId?: string | null;
  /** The meal lists no ingredients, so it is marked at once. */
  hasNothingToCheck?: boolean;
  onPantryChange: () => void;
  /** Stretches the button to line up with the text around it. */
  fullWidth?: boolean;
}) {
  const doneWord = meal.simpleMealId ? "done" : "cooked";
  // A change made here applies until the plan reloads with its own value.
  const [localChange, setLocalChange] = useState<{ from: string | null; to: string | null } | null>(null);
  const cookedMealId = localChange?.from === initialCookedMealId ? localChange.to : initialCookedMealId;
  const [cookDate, setCookDate] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function markDone() {
    if (isBusy) { return; }
    const id = crypto.randomUUID();
    setIsBusy(true);
    setMessage(null);
    try {
      const response = await clientFetch("/api/cooked-meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...meal, servings: null, plannedMeal: null, items: [] }),
      });
      if (!response.ok) {
        throw new Error("Unable to mark as done");
      }
      setLocalChange({ from: initialCookedMealId, to: id });
      onPantryChange();
    } catch {
      setMessage("Unable to mark this as done. Please try again.");
    } finally {
      setIsBusy(false);
    }
  }

  async function undo() {
    if (!cookedMealId || isBusy) { return; }
    setIsBusy(true);
    setMessage(null);
    try {
      const response = await clientFetch(`/api/cooked-meals/${cookedMealId}`, { method: "DELETE" });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok && response.status !== 404) {
        throw new Error("Unable to undo");
      }
      const unrestoredNames = typeof payload === "object" && payload !== null &&
        "unrestoredNames" in payload && Array.isArray(payload.unrestoredNames) ? payload.unrestoredNames : [];
      setLocalChange({ from: initialCookedMealId, to: null });
      setMessage(unrestoredNames.length
        ? `Undone, except ${unrestoredNames.join(", ")}, which changed since. Check it in your pantry.`
        : hasNothingToCheck ? null : "Undone. Your pantry is back to how it was.");
      onPantryChange();
    } catch {
      setMessage("Unable to undo. Please try again.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {cookedMealId ? (
        <>
          <span className="text-sm font-bold text-[#35644f]" role="status">{meal.simpleMealId ? "Done ✓" : "Cooked ✓"}</span>
          <button aria-label={meal.simpleMealId ? `Undo ${name}` : `Undo cooking ${name}`} className="min-h-11 rounded-lg px-2 text-sm font-bold text-[#35644f] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" disabled={isBusy} onClick={() => void undo()} type="button">{isBusy ? "Undoing…" : "Undo"}</button>
        </>
      ) : (
        <button aria-label={`Mark ${name} as ${doneWord}`} className={`pantry-button-secondary ${fullWidth ? "w-full px-2! max-sm:px-1! max-sm:text-[0.8125rem]!" : ""}`} disabled={isBusy} onClick={() => { if (hasNothingToCheck) { void markDone(); return; } setMessage(null); setCookDate(formatLocalDate(new Date())); }} type="button">Mark as {doneWord}</button>
      )}
      {message ? <p className="text-sm text-[#526354]" role="status">{message}</p> : null}
      {cookDate ? (
        <CookMealDialog
          onClose={() => setCookDate(null)}
          onCooked={(id) => { setLocalChange({ from: initialCookedMealId, to: id }); setCookDate(null); onPantryChange(); }}
          plannedMeal={plannedMeal}
          name={name}
          {...meal}
          today={cookDate}
        />
      ) : null}
    </div>
  );
}
