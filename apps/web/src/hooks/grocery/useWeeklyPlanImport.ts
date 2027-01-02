"use client";

import type { GroceryRecipe } from "@pantry/shared/grocery";
import { isSimpleMeal, type SimpleMeal } from "@pantry/shared/simple-meal";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { GroceryDraftApi } from "@/hooks/grocery/useGroceryDraft";
import { clientFetch } from "@/lib/client-cache";
import { parseLocalDate } from "@/lib/week";

type PlanToImport = { id: string; meals: { recipeId: string; plannedServings: number | null }[]; simpleMeals: SimpleMeal[] };

export function isWeekStart(value: string) {
  return parseLocalDate(value)?.getDay() === 1;
}

function isPlanResponse(value: unknown): value is { plan: PlanToImport | null } {
  if (typeof value !== "object" || value === null || !("plan" in value)) {
    return false;
  }
  const { plan } = value;
  return plan === null || (typeof plan === "object" && plan !== undefined &&
    "id" in plan && typeof plan.id === "string" &&
    "meals" in plan && Array.isArray(plan.meals) && plan.meals.every((meal: unknown) =>
      typeof meal === "object" && meal !== null &&
      "recipeId" in meal && typeof meal.recipeId === "string" &&
      "plannedServings" in meal && (meal.plannedServings === null || typeof meal.plannedServings === "number")) &&
    "simpleMeals" in plan && Array.isArray(plan.simpleMeals) && plan.simpleMeals.every(isSimpleMeal));
}

const countMeals = (count: number) => `${count} ${count === 1 ? "meal" : "meals"}`;

/** Adds a planned week's meals to the list once, when the page is opened with one. */
export function useWeeklyPlanImport(weekStart: string | null, editor: GroceryDraftApi, onFinished: () => void) {
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const startedRef = useRef<string | null>(null);
  const isReady = editor.draft !== null && editor.busy === null;

  async function importPlan(week: string) {
    if (!isWeekStart(week)) {
      throw new Error("The requested week must be a valid Monday date.");
    }
    const response = await clientFetch(`/api/weekly-plans/${week}`);
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !isPlanResponse(payload)) {
      throw new Error("Unable to load the weekly plan.");
    }
    const { plan } = payload;
    const { draft } = editor;
    if (!plan || !draft) {
      throw new Error("No weekly plan exists for that week.");
    }

    const hasImportedWeek = draft.importedWeeklyPlanId !== null;
    if (hasImportedWeek) {
      const previousCount = draft.recipes.filter(({ source }) => source === "WEEKLY_PLAN").length;
      const nextCount = plan.meals.length + plan.simpleMeals.length;
      const previous = previousCount ? `'s ${countMeals(previousCount)}` : "";
      if (!window.confirm(`Replace the currently imported week${previous} with ${countMeals(nextCount)} from the selected week? Manual recipes will stay.`)) {
        return;
      }
    }

    const recipes: GroceryRecipe[] = [
      ...draft.recipes.filter(({ source }) => source === "MANUAL"),
      ...plan.meals.map(({ recipeId, plannedServings }) => ({ recipeId, source: "WEEKLY_PLAN" as const, plannedServings })),
    ];
    // The editor shows its own message when either step fails.
    if (await editor.changeSources({ recipes, importedWeeklyPlanId: plan.id }) && await editor.save()) {
      setConfirmation("Weekly plan added to your grocery list.");
    } else {
      throw new Error("The weekly plan was not added to your saved list.");
    }
  }

  const startImport = useEffectEvent((week: string) => {
    setIsImporting(true);
    setError(null);
    importPlan(week).then(onFinished).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : "Unable to import the weekly plan.");
    }).finally(() => setIsImporting(false));
  });

  useEffect(() => {
    const key = `${weekStart}:${attempt}`;
    if (!weekStart || !isReady || startedRef.current === key) {
      return;
    }
    startedRef.current = key;
    startImport(weekStart);
  }, [attempt, isReady, weekStart]);

  useEffect(() => {
    if (!confirmation) {
      return;
    }
    const timeout = window.setTimeout(() => setConfirmation(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [confirmation]);

  return {
    isImporting,
    error,
    confirmation,
    canRetry: weekStart !== null && isWeekStart(weekStart),
    retry: () => { setError(null); setAttempt((current) => current + 1); },
  };
}

export type WeeklyPlanImport = ReturnType<typeof useWeeklyPlanImport>;
