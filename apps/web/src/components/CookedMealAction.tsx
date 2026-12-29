"use client";

import { useState } from "react";

import CookMealDialog, { type PlannedMealToCook } from "@/components/CookMealDialog";
import { clientFetch } from "@/lib/client-cache";
import { formatLocalDate } from "@/lib/week";

/** "Mark as cooked", its review dialog, and Undo. */
export default function CookedMealAction({
  recipeId,
  recipeName,
  plannedMeal = null,
  initialCookedMealId = null,
  onPantryChange,
  fullWidth = false,
}: {
  recipeId: string;
  recipeName: string;
  plannedMeal?: PlannedMealToCook | null;
  initialCookedMealId?: string | null;
  onPantryChange: () => void;
  /** Stretches the button to line up with the text around it. */
  fullWidth?: boolean;
}) {
  // A change made here applies until the plan reloads with its own value.
  const [localChange, setLocalChange] = useState<{ from: string | null; to: string | null } | null>(null);
  const cookedMealId = localChange?.from === initialCookedMealId ? localChange.to : initialCookedMealId;
  const [cookDate, setCookDate] = useState<string | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function undo() {
    if (!cookedMealId || isUndoing) { return; }
    setIsUndoing(true);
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
        : "Undone. Your pantry is back to how it was.");
      onPantryChange();
    } catch {
      setMessage("Unable to undo. Please try again.");
    } finally {
      setIsUndoing(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {cookedMealId ? (
        <>
          <span className="text-sm font-bold text-[#35644f]" role="status">Cooked ✓</span>
          <button aria-label={`Undo cooking ${recipeName}`} className="min-h-11 rounded-lg px-2 text-sm font-bold text-[#35644f] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" disabled={isUndoing} onClick={() => void undo()} type="button">{isUndoing ? "Undoing…" : "Undo"}</button>
        </>
      ) : (
        <button aria-label={`Mark ${recipeName} as cooked`} className={`pantry-button-secondary ${fullWidth ? "w-full px-2! max-sm:px-1! max-sm:text-[0.8125rem]!" : ""}`} onClick={() => { setMessage(null); setCookDate(formatLocalDate(new Date())); }} type="button">Mark as cooked</button>
      )}
      {message ? <p className="text-sm text-[#526354]" role="status">{message}</p> : null}
      {cookDate ? (
        <CookMealDialog
          onClose={() => setCookDate(null)}
          onCooked={(id) => { setLocalChange({ from: initialCookedMealId, to: id }); setCookDate(null); onPantryChange(); }}
          plannedMeal={plannedMeal}
          recipeId={recipeId}
          recipeName={recipeName}
          today={cookDate}
        />
      ) : null}
    </div>
  );
}
