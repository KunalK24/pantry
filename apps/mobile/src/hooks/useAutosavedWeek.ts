import type { RecipeSummary } from "@pantry/shared/recipe";
import type { SimpleMealText } from "@pantry/shared/simple-meal";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, getJson, peekJson, putJson } from "@/api/client";
import { trackPlanSave } from "@/meal-planner/pending-save";
import { currentWeekStart, isWeeklyPlanResponse, type MealSlot, type WeeklyPlan } from "@/meal-planner/plan";

export const MAX_WEEK_MEALS = 70;

export type DraftMeal = {
  /** Also the saved ID of a meal without a recipe. */
  key: string;
  dayOffset: number;
  mealSlot: MealSlot | null;
  /** Null plans one full recipe batch. */
  plannedServings: number | null;
  cookedMealId: string | null;
} & ({ recipeId: string; simple?: undefined } | { recipeId: null; simple: SimpleMealText });

/** "pending" means a change is waiting for its save to start. */
export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error" | "conflict";

function toDraft(plan: WeeklyPlan | null): DraftMeal[] {
  if (!plan) return [];
  return [
    ...plan.meals.map((meal) => ({
      key: meal.id, recipeId: meal.recipeId, dayOffset: meal.dayOffset, mealSlot: meal.mealSlot,
      plannedServings: meal.plannedServings, cookedMealId: meal.cookedMealId ?? null,
    })),
    ...(plan.simpleMeals ?? []).map(({ id, dayOffset, mealSlot, name, ingredients, cookedMealId }) => ({
      key: id, recipeId: null, simple: { name, ingredients }, dayOffset, mealSlot, plannedServings: null, cookedMealId,
    })),
  ];
}

function toInput(meals: DraftMeal[], recipes: RecipeSummary[]) {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const recipeMeals = meals.flatMap((meal) => meal.recipeId === null ? [] : [meal]);
  const simpleMeals = meals.flatMap(({ key, dayOffset, mealSlot, simple }) => simple ? [{ id: key, dayOffset, mealSlot, ...simple }] : []);
  return { simpleMeals, meals: recipeMeals.map((meal, index) => ({
    recipeId: meal.recipeId,
    dayOffset: meal.dayOffset,
    position: recipeMeals.slice(0, index).filter((previous) => previous.dayOffset === meal.dayOffset).length,
    mealSlot: meal.mealSlot,
    // A recipe whose yield was removed after planning goes back to one full batch.
    plannedServings: byId.get(meal.recipeId)?.servings ? meal.plannedServings : null,
  })) };
}

const planPath = (weekStart: string) => `/api/weekly-plans/${weekStart}` as const;

/**
 * One week of the meal plan, saved shortly after each change. Saves run one at a time; a change made while
 * one is in flight is sent next. If a save fails the edits stay on screen and the next change or `retry` sends them again.
 */
export function useAutosavedWeek({ token, recipes, onUnauthorized }: {
  token: string;
  /** Used to tell whether a recipe still has a serving yield. */
  recipes: RecipeSummary[];
  onUnauthorized: () => void;
}) {
  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const initial = peekJson(planPath(weekStart), isWeeklyPlanResponse, token);
  const [loadedWeek, setLoadedWeek] = useState<string | null>(() => initial ? weekStart : null);
  const [meals, setMeals] = useState<DraftMeal[]>(() => toDraft(initial?.plan ?? null));
  const [revision, setRevision] = useState<number | null>(() => initial?.plan?.revision ?? null);
  const [loading, setLoading] = useState(() => !initial);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const mealsRef = useRef(meals);
  const revisionRef = useRef(revision);
  const recipesRef = useRef(recipes);
  const pendingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const forceRef = useRef(false);
  const finishTrackingRef = useRef<(() => void) | null>(null);

  /** Lets Home wait for this change instead of loading the plan from before it. */
  function startTracking() {
    finishTrackingRef.current ??= trackPlanSave();
  }

  function stopTracking() {
    finishTrackingRef.current?.();
    finishTrackingRef.current = null;
  }

  useEffect(() => { recipesRef.current = recipes; }, [recipes]);

  useFocusEffect(useCallback(() => {
    void reloadCount;
    // Never replace edits that have not reached the server.
    if (pendingRef.current || inFlightRef.current) return;
    const force = forceRef.current;
    forceRef.current = false;
    let active = true;
    getJson(planPath(weekStart), isWeeklyPlanResponse, token, force).then(({ plan }) => {
      if (!active || pendingRef.current || inFlightRef.current) return;
      const next = toDraft(plan);
      mealsRef.current = next;
      revisionRef.current = plan?.revision ?? null;
      setMeals(next);
      setRevision(plan?.revision ?? null);
      setLoadedWeek(weekStart);
      setLoadError(null);
      setLoading(false);
      setStatus((current) => current === "saved" ? current : "idle");
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setLoadError(caught instanceof Error ? caught.message : "Unable to load this week.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [onUnauthorized, reloadCount, token, weekStart]));

  /** Sends the latest meals, repeating while changes keep arriving. Resolves false if a save failed. */
  function save(): Promise<boolean> {
    if (inFlightRef.current) return inFlightRef.current.then((saved) => saved && pendingRef.current ? save() : saved);
    const week = weekStart;
    startTracking();
    setStatus("saving");
    const run = (async () => {
      try {
        while (pendingRef.current) {
          pendingRef.current = false;
          const sent = mealsRef.current;
          const result = await putJson(planPath(week), { ...toInput(sent, recipesRef.current), expectedRevision: revisionRef.current },
            isWeeklyPlanResponse, token);
          if (!result.plan) throw new Error("Pantry returned an empty plan after saving.");
          revisionRef.current = result.plan.revision;
          setRevision(result.plan.revision);
          // Take the server's ids, unless another change is already waiting to go.
          if (!pendingRef.current && mealsRef.current === sent) {
            const next = toDraft(result.plan);
            mealsRef.current = next;
            setMeals(next);
          }
        }
        setSaveError(null);
        setStatus("saved");
        return true;
      } catch (caught) {
        pendingRef.current = true;
        if (caught instanceof ApiError && caught.status === 401) {
          onUnauthorized();
        } else if (caught instanceof ApiError && caught.status === 409) {
          setStatus("conflict");
          setSaveError("This week changed on another device. Load the latest plan to keep planning.");
        } else {
          setStatus("error");
          setSaveError(caught instanceof ApiError && caught.status === 400
            ? caught.message.toLowerCase().includes("serving")
              ? "A recipe no longer has a serving size. Load the latest plan and try again."
              : "A planned recipe is no longer available. Load the latest plan and try again."
            : caught instanceof Error ? caught.message : "Unable to save this week.");
        }
        return false;
      }
    })().finally(() => {
      inFlightRef.current = null;
      // A newer change that is waiting for its own save keeps Home waiting too.
      if (!timerRef.current) stopTracking();
    });
    inFlightRef.current = run;
    return run;
  }

  /** Applies a change on screen at once and saves it shortly after. */
  function change(update: (current: DraftMeal[]) => DraftMeal[], delay = 300) {
    const next = update(mealsRef.current);
    mealsRef.current = next;
    setMeals(next);
    pendingRef.current = true;
    startTracking();
    if (status !== "conflict") setStatus("pending");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { timerRef.current = null; void save(); }, delay);
  }

  /** Saves anything waiting now. Resolves true when nothing is left unsaved. */
  function flush(): Promise<boolean> {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (!pendingRef.current) return inFlightRef.current ?? Promise.resolve(true);
    return save();
  }

  /** Moves to another week. Call it only when nothing is left unsaved (after `flush` resolves true). */
  function showWeek(week: string) {
    if (week === weekStart) return;
    setStatus("idle");
    setSaveError(null);
    setLoadError(null);
    setLoading(true);
    setLoadedWeek(null);
    setWeekStart(week);
  }

  /** Drops unsaved edits and loads the server's copy of `week`. */
  function load(week: string) {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    pendingRef.current = false;
    if (!inFlightRef.current) stopTracking();
    forceRef.current = true;
    setSaveError(null);
    setStatus("idle");
    setLoadError(null);
    setLoading(true);
    if (week !== weekStart) {
      setLoadedWeek(null);
      setWeekStart(week);
    } else {
      setReloadCount((count) => count + 1);
    }
  }

  // When the planner closes, send what is still waiting rather than dropping it.
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; });
  useEffect(() => () => { void flushRef.current(); }, []);

  return {
    weekStart, meals, revision, loading, loadError, status, saveError,
    isReady: loadedWeek === weekStart && !loading,
    hasUnsaved: status === "pending" || status === "saving" || status === "error" || status === "conflict",
    change, flush, retry: () => { void save(); }, load, showWeek,
  };
}
