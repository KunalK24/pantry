"use client";

import DialogHeader from "@/components/DialogHeader";
import { clientFetch, invalidateClientCache, peekClientCache, rememberClientCache } from "@/lib/client-cache";

import { isRecipeSummaryPage, type RecipeSummary } from "@pantry/shared/recipe";
import { isSimpleMeal, type SimpleMeal, type SimpleMealText } from "@pantry/shared/simple-meal";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import MealRecipeDialog from "@/components/MealRecipeDialog";
import MealSlotChoice from "@/components/MealSlotChoice";
import PlannedMealCard, { SimpleMealCard } from "@/components/PlannedMealCard";
import { Plank } from "@/components/Shelf";
import { isMealSlot, MEAL_SLOTS, mealSlotLabel, type MealSlot } from "@/lib/meal-slots";
import { duplicateMealAcrossDays, isPlannedAlready, type PlannerDraftMeal } from "@/lib/meal-planner-draft";
import {
  formatLocalDate,
  getLocalWeekStart,
  getWeekDates,
  resolveWeekStart,
  shiftWeek,
} from "@/lib/week";
import { useAutosave } from "@/hooks/useAutosave";
import type { SaveFailure } from "@/lib/autosave";

type WeeklyPlanMeal = {
  id: string;
  recipeId: string;
  dayOffset: number;
  position: number;
  mealSlot: MealSlot | null;
  plannedServings: number | null;
};

type WeeklyPlan = {
  id: string;
  weekStart: string;
  revision: number;
  updatedAt: string;
  meals: WeeklyPlanMeal[];
  simpleMeals: SimpleMeal[];
};

type PlanLoadState = "loading" | "ready" | "error";
type RecipeLoadState = "loading" | "ready" | "error";

const RECIPES_PATH = "/api/recipes?view=summary";
const MAX_MEALS_PER_WEEK = 70;
const MAX_SERVINGS = 10_000;

function validServingsInput(value: string) {
  return value === "" || (/^[1-9]\d*$/u.test(value) && Number(value) <= MAX_SERVINGS);
}

const dayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const shortDayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const weekButton = "flex min-h-11 min-w-11 items-center justify-center rounded-full bg-[#5d3e48] text-xl text-[#fff4df] transition-colors hover:bg-[#714f5a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50";

function isWeeklyPlanMeal(value: unknown): value is WeeklyPlanMeal {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "recipeId" in value &&
    typeof value.recipeId === "string" &&
    "dayOffset" in value &&
    typeof value.dayOffset === "number" &&
    Number.isInteger(value.dayOffset) &&
    value.dayOffset >= 0 &&
    value.dayOffset <= 6 &&
    "position" in value &&
    typeof value.position === "number" &&
    Number.isInteger(value.position) &&
    value.position >= 0 &&
    "mealSlot" in value &&
    (value.mealSlot === null || isMealSlot(value.mealSlot)) &&
    "plannedServings" in value &&
    (value.plannedServings === null ||
      (typeof value.plannedServings === "number" &&
        Number.isInteger(value.plannedServings) && value.plannedServings > 0))
  );
}

function isWeeklyPlan(value: unknown): value is WeeklyPlan {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "weekStart" in value &&
    typeof value.weekStart === "string" &&
    "revision" in value &&
    typeof value.revision === "number" &&
    Number.isInteger(value.revision) &&
    value.revision >= 0 &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string" &&
    "meals" in value &&
    Array.isArray(value.meals) &&
    value.meals.every(isWeeklyPlanMeal) &&
    "simpleMeals" in value &&
    Array.isArray(value.simpleMeals) &&
    value.simpleMeals.every(isSimpleMeal)
  );
}

function isWeeklyPlanResponse(
  value: unknown,
): value is { plan: WeeklyPlan | null } {
  return (
    typeof value === "object" &&
    value !== null &&
    "plan" in value &&
    (value.plan === null || isWeeklyPlan(value.plan))
  );
}

function toDraftMeals(plan: WeeklyPlan | null): PlannerDraftMeal[] {
  if (!plan) {
    return [];
  }
  return [
    ...plan.meals.map((meal) => ({
      key: meal.id,
      recipeId: meal.recipeId,
      dayOffset: meal.dayOffset,
      mealSlot: meal.mealSlot,
      plannedServings: meal.plannedServings,
    })),
    ...plan.simpleMeals.map(({ id, dayOffset, mealSlot, name, ingredients }) => ({
      key: id, recipeId: null, dayOffset, mealSlot, plannedServings: null, simple: { name, ingredients },
    })),
  ];
}

function toPlanInput(
  meals: PlannerDraftMeal[],
  recipeById: ReadonlyMap<string, RecipeSummary>,
) {
  const recipeMeals = meals.flatMap((meal) => meal.recipeId === null ? [] : [meal]).map((meal, index, allMeals) => {
    const position = allMeals
      .slice(0, index)
      .filter((candidate) => candidate.dayOffset === meal.dayOffset).length;
    const recipe = recipeById.get(meal.recipeId);

    return {
      recipeId: meal.recipeId,
      dayOffset: meal.dayOffset,
      position,
      mealSlot: meal.mealSlot,
      // A recipe whose yield was removed after planning now counts as one full batch.
      plannedServings: recipe && !recipe.servings ? null : meal.plannedServings,
    };
  });
  const simpleMeals = meals.flatMap(({ key, dayOffset, mealSlot, simple }) => simple ? [{ id: key, dayOffset, mealSlot, ...simple }] : []);
  return { meals: recipeMeals, simpleMeals };
}

const SAVE_MESSAGES: Partial<Record<string, string>> = {
  offline: "Can’t reach Pantry right now. Your changes are kept here and will save automatically.",
  conflict: "This week changed elsewhere, so your last change was not saved. Load the latest plan to keep planning.",
  rejected: "Could not save your last change. It’s still here, so you can try again.",
};

class PlanSaveError extends Error {
  constructor(readonly status: number) {
    super("Unable to save weekly plan");
  }
}

function classifySaveError(error: unknown): SaveFailure {
  if (!(error instanceof PlanSaveError)) {
    // The browser reports a failed connection as a TypeError.
    return error instanceof TypeError ? "offline" : "rejected";
  }
  return error.status === 409 ? "conflict" : error.status >= 500 ? "offline" : "rejected";
}

export default function MealPlanner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedWeek = searchParams.get("week");
  const requestedRecipeId = searchParams.get("recipeId");
  const guideQuery = searchParams.get("guide") === "1" ? "&guide=1" : "";
  const weekStart = useMemo(
    () => resolveWeekStart(requestedWeek),
    [requestedWeek],
  );
  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const cachedRecipes = peekClientCache(RECIPES_PATH, isRecipeSummaryPage)?.recipes;
  const cachedPlan = peekClientCache(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse);
  const [recipes, setRecipes] = useState<RecipeSummary[]>(() => cachedRecipes ?? []);
  const [recipeLoadState, setRecipeLoadState] =
    useState<RecipeLoadState>(() => cachedRecipes ? "ready" : "loading");
  const [recipeRequestNumber, setRecipeRequestNumber] = useState(0);
  const [draftMeals, setDraftMeals] = useState<PlannerDraftMeal[]>(() => toDraftMeals(cachedPlan?.plan ?? null));
  const [servingsInputs, setServingsInputs] = useState<Record<string, string>>({});
  const [planLoadState, setPlanLoadState] = useState<PlanLoadState>(() => cachedPlan ? "ready" : "loading");
  const [loadedWeek, setLoadedWeek] = useState<string | null>(() => cachedPlan ? weekStart : null);
  const [planRequestNumber, setPlanRequestNumber] = useState(0);
  const [servingsError, setServingsError] = useState(false);
  /** Why Pantry refused the last save, when the words in a meal are the reason. */
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [placementNotice, setPlacementNotice] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<{
    dayOffset: number;
    mealSlot: MealSlot;
  } | null>(null);
  const [quickMealSlot, setQuickMealSlot] = useState<MealSlot>("dinner");
  const [duplicateTarget, setDuplicateTarget] = useState<PlannerDraftMeal | null>(null);
  const [duplicateDays, setDuplicateDays] = useState<number[]>([]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const duplicateDialogRef = useRef<HTMLDialogElement>(null);
  const recipesRef = useRef<RecipeSummary[]>(cachedRecipes ?? []);
  const recipesReadyRef = useRef(Boolean(cachedRecipes));
  const planReadyRef = useRef(Boolean(cachedPlan));
  // Saves outlive the render that started them, so they read the latest plan here.
  const planRef = useRef({ week: weekStart, meals: draftMeals, revision: cachedPlan?.plan?.revision ?? null });
  const hasInvalidServings = draftMeals.some((meal) =>
    !validServingsInput(servingsInputs[meal.key] ?? String(meal.plannedServings ?? "")),
  );

  const recipeById = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe])),
    [recipes],
  );

  const autosave = useAutosave(async () => {
    const { week, meals, revision } = planRef.current;
    const response = await clientFetch(`/api/weekly-plans/${week}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...toPlanInput(meals, recipeById), expectedRevision: revision }),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !isWeeklyPlanResponse(payload) || !payload.plan) {
      const blocked = response.status === 422 && typeof payload === "object" && payload !== null &&
        "error" in payload && typeof payload.error === "string" ? payload.error : null;
      setBlockedMessage(blocked);
      throw new PlanSaveError(response.status);
    }
    setBlockedMessage(null);
    rememberClientCache(`/api/weekly-plans/${week}`, payload);
    // Saving gives meals new ids. Keeping the ones on screen leaves an open meal open.
    if (planRef.current.week === week) {
      planRef.current.revision = payload.plan.revision;
    }
  }, classifySaveError);

  /** Shows a change at once. It saves itself in a moment. */
  function changeMeals(meals: PlannerDraftMeal[]) {
    planRef.current.meals = meals;
    setDraftMeals(meals);
    setServingsError(false);
    setPlacementNotice(null);
    // Home must not show the plan from before this change.
    invalidateClientCache(["/api/weekly-plans", "/api/home"]);
    autosave.markChanged();
  }

  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-signed-in-header]");
    if (!header) {
      return;
    }

    const measure = () => setHeaderHeight(header.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const dialog = duplicateDialogRef.current;
    if (!dialog) {
      return;
    }
    if (duplicateTarget && !dialog.open) {
      dialog.showModal();
    } else if (!duplicateTarget && dialog.open) {
      dialog.close();
    }
  }, [duplicateTarget]);

  useEffect(() => {
    if (requestedWeek !== weekStart) {
      router.replace(`/meal-planner?week=${weekStart}${requestedRecipeId ? `&recipeId=${encodeURIComponent(requestedRecipeId)}` : ""}${guideQuery}`);
    }
  }, [guideQuery, requestedRecipeId, requestedWeek, router, weekStart]);

  useEffect(() => {
    const controller = new AbortController();

    clientFetch(RECIPES_PATH, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isRecipeSummaryPage(payload)) {
          throw new Error("Unable to load recipes");
        }

        setRecipes(payload.recipes);
        recipesRef.current = payload.recipes;
        recipesReadyRef.current = true;
        setRecipeLoadState("ready");

        if (planReadyRef.current) {
          const recipeIds = new Set(payload.recipes.map((recipe) => recipe.id));

          // Deleting a recipe already took its meals off the saved plan.
          planRef.current.meals = planRef.current.meals.filter((meal) => meal.recipeId === null || recipeIds.has(meal.recipeId));
          setDraftMeals(planRef.current.meals);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        recipesReadyRef.current = false;
        setRecipeLoadState("error");
      });

    return () => controller.abort();
  }, [recipeRequestNumber]);

  const hasUnsavedMeals = useEffectEvent(() => autosave.hasUnsaved());
  const discardUnsavedMeals = useEffectEvent(() => autosave.discard());
  const sendUnsavedMeals = useEffectEvent(() => void autosave.flush());

  useEffect(() => {
    const controller = new AbortController();

    clientFetch(`/api/weekly-plans/${weekStart}`, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isWeeklyPlanResponse(payload)) {
          throw new Error("Unable to load weekly plan");
        }

        const loadedMeals = toDraftMeals(payload.plan);
        const recipeIds = new Set(
          recipesRef.current.map((recipe) => recipe.id),
        );
        const availableMeals = recipesReadyRef.current
          ? loadedMeals.filter((meal) => meal.recipeId === null || recipeIds.has(meal.recipeId))
          : loadedMeals;

        planReadyRef.current = true;
        setLoadedWeek(weekStart);
        setPlanLoadState("ready");
        if (hasUnsavedMeals()) {
          if (planRef.current.week === weekStart) {
            return;
          }
          discardUnsavedMeals();
        }
        planRef.current = { week: weekStart, meals: availableMeals, revision: payload.plan?.revision ?? null };
        setDraftMeals(availableMeals);
        setServingsInputs({});
        setServingsError(false);
        setPickerTarget(null);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        planReadyRef.current = false;
        setLoadedWeek(weekStart);
        setPlanLoadState("error");
      });

    return () => {
      controller.abort();
      // The browser's own back button can change the week without going through navigateToWeek.
      sendUnsavedMeals();
    };
  }, [planRequestNumber, weekStart]);

  const quickRecipe = requestedRecipeId ? recipeById.get(requestedRecipeId) : null;

  function clearQuickRecipe() {
    router.replace(`/meal-planner?week=${weekStart}${guideQuery}`);
  }

  async function navigateToWeek(nextWeek: string) {
    if (nextWeek === weekStart) {
      return;
    }

    if (!(await autosave.flush())) {
      if (!window.confirm("Your last changes could not be saved. Discard them and change weeks?")) {
        return;
      }
      autosave.discard();
    }

    planReadyRef.current = false;
    setPlanLoadState("loading");
    setLoadedWeek(null);
    setDraftMeals([]);
    setServingsInputs({});
    setServingsError(false);
    setPlacementNotice(null);
    setPickerTarget(null);
    setDuplicateTarget(null);
    router.push(`/meal-planner?week=${nextWeek}${requestedRecipeId ? `&recipeId=${encodeURIComponent(requestedRecipeId)}` : ""}${guideQuery}`);
  }

  function addMeal(food: { recipeId: string } | { recipeId: null; simple: SimpleMealText }) {
    if (
      pickerTarget === null ||
      draftMeals.length >= MAX_MEALS_PER_WEEK
    ) {
      return;
    }

    changeMeals([
      ...planRef.current.meals,
      {
        key: crypto.randomUUID(),
        ...food,
        dayOffset: pickerTarget.dayOffset,
        mealSlot: pickerTarget.mealSlot,
        plannedServings: null,
      },
    ]);
    setPickerTarget(null);
  }

  function placeQuickRecipe(dayOffset: number) {
    if (!quickRecipe || planLoadState !== "ready" || loadedWeek !== weekStart || draftMeals.length >= MAX_MEALS_PER_WEEK) {
      return;
    }
    changeMeals([...planRef.current.meals, {
      key: crypto.randomUUID(), recipeId: quickRecipe.id, dayOffset, mealSlot: quickMealSlot, plannedServings: null,
    }]);
    setPlacementNotice(`${quickRecipe.name} added to ${mealSlotLabel(quickMealSlot)} on ${dayFormatter.format(weekDates[dayOffset])}.`);
    clearQuickRecipe();
  }

  function assignMealSlot(key: string, mealSlot: MealSlot) {
    changeMeals(planRef.current.meals.map((meal) =>
      meal.key === key ? { ...meal, mealSlot } : meal,
    ));
  }

  function changePlannedServings(key: string, rawValue: string) {
    setServingsInputs((current) => ({ ...current, [key]: rawValue }));
    if (!validServingsInput(rawValue)) {return;}
    const plannedServings = rawValue === "" ? null : Number(rawValue);
    changeMeals(planRef.current.meals.map((meal) =>
      meal.key === key && meal.recipeId !== null ? { ...meal, plannedServings } : meal,
    ));
  }

  function changeSimpleMeal(key: string, simple: SimpleMealText) {
    changeMeals(planRef.current.meals.map((meal) =>
      meal.key === key && meal.recipeId === null ? { ...meal, simple } : meal,
    ));
  }

  function mealName(meal: PlannerDraftMeal) {
    return meal.simple?.name ?? (meal.recipeId === null ? undefined : recipeById.get(meal.recipeId)?.name);
  }

  /** Breakfast first, with meals that have no meal type last. */
  function mealsOnDay(dayOffset: number) {
    const slotOrder = (meal: PlannerDraftMeal) => meal.mealSlot ? MEAL_SLOTS.indexOf(meal.mealSlot) : MEAL_SLOTS.length;
    return draftMeals.filter((meal) => meal.dayOffset === dayOffset)
      .sort((left, right) => slotOrder(left) - slotOrder(right));
  }

  function removeMeal(key: string) {
    const removedMeal = draftMeals.find((meal) => meal.key === key);
    if (!removedMeal) {
      return;
    }
    const dayMeals = mealsOnDay(removedMeal.dayOffset);
    const removedIndex = dayMeals.findIndex((meal) => meal.key === key);

    changeMeals(planRef.current.meals.filter((meal) => meal.key !== key));
    requestAnimationFrame(() => {
      const removeButtons = document.querySelectorAll<HTMLButtonElement>(
        `[data-meal-remove-day="${removedMeal.dayOffset}"]`,
      );
      const target =
        removeButtons[removedIndex] ??
        removeButtons[removedIndex - 1] ??
        document.querySelector<HTMLButtonElement>(
          `[data-add-meal-day="${removedMeal.dayOffset}"]`,
        );
      target?.focus();
    });
  }

  function duplicateMeal() {
    if (!duplicateTarget || !planReadyRef.current ||
        duplicateDays.length === 0 ||
        duplicateDays.length > MAX_MEALS_PER_WEEK - draftMeals.length) {
      return;
    }

    const result = duplicateMealAcrossDays(
      draftMeals,
      duplicateTarget.key,
      duplicateDays,
      () => crypto.randomUUID(),
      MAX_MEALS_PER_WEEK,
    );
    if (result.added > 0) {
      changeMeals(result.meals);
      setPlacementNotice(`Copied ${mealName(duplicateTarget) ?? "meal"} to ${result.added} ${result.added === 1 ? "day" : "days"}.`);
    }
    setDuplicateTarget(null);
    setDuplicateDays([]);
  }

  async function addWeekToGroceryList() {
    if (hasInvalidServings) {
      setServingsError(true);
      return;
    }
    if (!(await autosave.flush())) {
      return;
    }

    router.push(`/grocery-list?importWeek=${weekStart}${guideQuery}`);
  }

  function loadLatestPlan() {
    planReadyRef.current = false;
    setPlanLoadState("loading");
    setLoadedWeek(null);
    invalidateClientCache([`/api/weekly-plans/${weekStart}`]);
    setPlanRequestNumber((current) => current + 1);
  }

  const planReady = planLoadState === "ready" && loadedWeek === weekStart;
  const visiblePlanLoadState =
    loadedWeek === weekStart ? planLoadState : "loading";
  const hasLoadError =
    visiblePlanLoadState === "error" || recipeLoadState === "error";
  const hasConflict = autosave.state === "conflict";
  const saveMessage = autosave.state === "rejected" && blockedMessage ? blockedMessage : SAVE_MESSAGES[autosave.state];
  const mutationsDisabled = !planReady || hasConflict;
  const addMealDisabled =
    mutationsDisabled ||
    recipeLoadState !== "ready" ||
    draftMeals.length >= MAX_MEALS_PER_WEEK;
  const groceryDisabled =
    !planReady ||
    recipeLoadState !== "ready" ||
    hasLoadError ||
    hasConflict ||
    !draftMeals.some((meal) => meal.recipeId !== null || meal.simple.ingredients.length > 0);
  const currentWeekStart = formatLocalDate(getLocalWeekStart());
  const isCurrentWeek = weekStart === currentWeekStart;
  const todayDateKey = formatLocalDate(new Date());
  // -1 when today is in another week.
  const todayOffset = weekDates.findIndex((date) => formatLocalDate(date) === todayDateKey);

  if (recipeLoadState === "loading" || visiblePlanLoadState === "loading") {
    return (
      <p
        className="pantry-loading"
        role="status"
      >
        Loading meal planner...
      </p>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-7">
      {quickRecipe ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#b8d3bd] bg-[#e8f0e8] p-4"><div><p className="font-bold text-[#24342b]">Plan {quickRecipe.name}</p><p className="mt-1 text-sm text-[#526354]">Choose a meal, then select Plan here on a day.</p></div><MealSlotChoice label="Plan it for" onChange={setQuickMealSlot} value={quickMealSlot} /><button className="min-h-10 rounded-lg px-3 text-sm font-bold text-[#35644f] hover:bg-white/60" onClick={clearQuickRecipe} type="button">Cancel</button></div> : requestedRecipeId && recipeLoadState === "ready" ? <div className="flex flex-wrap items-center gap-3" role="alert"><p className="text-sm text-red-800">That recipe is no longer available.</p><button className="text-sm font-bold text-[#35644f] underline" onClick={clearQuickRecipe} type="button">Choose another recipe</button></div> : null}
      {placementNotice ? <p className="text-sm font-semibold text-[#35644f]" role="status">{placementNotice}</p> : null}
      <div className="-mx-2 bg-background px-2 pb-1 lg:sticky lg:z-20 lg:pt-3" style={{ top: headerHeight }}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <section aria-label="Choose planning week" className="flex items-center gap-3 max-sm:w-full max-sm:justify-between">
            <button
              aria-label="Previous week"
              className={weekButton}
              onClick={() => void navigateToWeek(shiftWeek(weekStart, -1))}
              title="Previous week"
              type="button"
            >
              <span aria-hidden="true">←</span>
            </button>
            <div className="min-w-0 max-sm:text-center sm:min-w-56 sm:text-center">
              <p className="[font-family:Georgia,serif] text-2xl font-bold leading-tight tracking-[-0.03em] text-[#1c2c24] sm:text-3xl">
                {dateFormatter.format(weekDates[0])} – {dateFormatter.format(weekDates[6])}
              </p>
              {isCurrentWeek ? <p className="text-sm font-bold text-[#5d3e48]">This week</p> : (
                <button
                  className="rounded-md text-sm font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
                  onClick={() => void navigateToWeek(currentWeekStart)}
                  type="button"
                >
                  Go to this week
                </button>
              )}
            </div>
            <button
              aria-label="Next week"
              className={weekButton}
              onClick={() => void navigateToWeek(shiftWeek(weekStart, 1))}
              title="Next week"
              type="button"
            >
              <span aria-hidden="true">→</span>
            </button>
          </section>
          <div aria-label="Plan actions" className="flex flex-wrap items-center gap-2 max-sm:w-full sm:gap-3" role="group">
            <span
              aria-live="polite"
              className={`text-sm font-semibold max-sm:w-full max-sm:text-center ${saveMessage ? "text-[#9b5f34]" : "text-[#35644f]"}`}
            >
              {!planReady ? "" : saveMessage ? "Not saved" : autosave.state === "saved" ? "Plan saved" : "Saving…"}
            </span>
            <button
              className="pantry-button-primary max-sm:flex-1"
              disabled={groceryDisabled}
              onClick={() => void addWeekToGroceryList()}
              type="button"
            >
              Add week to grocery list
            </button>
          </div>
        </div>

      </div>

      {servingsError ? <p className="text-sm font-semibold text-red-800" role="alert">Correct planned servings before adding this week to your grocery list.</p> : null}
      {saveMessage && planReady ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">{saveMessage}</p>
          <button
            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50"
            onClick={() => {
              if (hasConflict) {
                autosave.discard();
                loadLatestPlan();
              } else {
                void autosave.flush();
              }
            }}
            type="button"
          >
            {hasConflict ? "Load latest plan" : "Try again"}
          </button>
        </div>
      ) : null}

      {recipeLoadState === "error" ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">
            Unable to load recipes. Your plan has been preserved.
          </p>
          <button
            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
            onClick={() => {
              recipesReadyRef.current = false;
              setRecipeLoadState(recipesRef.current.length ? "ready" : "loading");
              invalidateClientCache(["/api/recipes"]);
              setRecipeRequestNumber((current) => current + 1);
            }}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : recipes.length === 0 ? (
        <p className="text-sm font-semibold text-[#6f7a71]">
          No recipes yet.{" "}
          <Link className="font-bold text-[#35644f] underline" href="/recipes">
            Create a recipe
          </Link>
          , or plan a meal without one.
        </p>
      ) : null}

      {visiblePlanLoadState === "error" ? (
        <div className="space-y-3" role="alert">
          <p className="text-sm font-semibold text-red-800">
            Unable to load this weekly plan.
          </p>
          <button
            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
            onClick={loadLatestPlan}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : (
        // Days read across in pairs on large screens, Monday and Tuesday first, with Sunday centered under them.
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2 lg:gap-5">
          {weekDates.map((date, dayOffset) => {
            const dayName = dayFormatter.format(date);
            const dayMeals = mealsOnDay(dayOffset);
            const isToday = dayOffset === todayOffset;
            return (
              <section
                aria-labelledby={`planner-day-${dayOffset}`}
                className={`flex min-w-0 flex-col overflow-hidden rounded-[1.5rem] lg:last:col-span-2 lg:last:mx-auto lg:last:w-[calc(50%-0.625rem)] ${isToday ? "bg-[#f7ecd2]" : "bg-[#efe3e6]"}`}
                key={dayOffset}
              >
                <div className="flex flex-1 gap-3 p-3 sm:gap-4 sm:p-4">
                  <h2 className={`flex w-14 shrink-0 flex-col items-center justify-center self-start rounded-2xl py-1.5 ${isToday ? "bg-[#ecc068]" : ""}`} id={`planner-day-${dayOffset}`}>
                    <span aria-hidden="true" className="text-sm font-bold text-[#425347]">{shortDayFormatter.format(date)}</span>
                    <span aria-hidden="true" className="[font-family:Georgia,serif] text-2xl font-bold leading-none tracking-[-0.03em] text-[#1c2c24]">{date.getDate()}</span>
                    <span className="sr-only">{dayName}, {dateFormatter.format(date)}{isToday ? ", today" : ""}</span>
                  </h2>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {dayMeals.length > 0 ? (
                      <ol className="space-y-2">
                        {dayMeals.map((meal) => {
                          const card = {
                            copyDisabled: mutationsDisabled || draftMeals.length >= MAX_MEALS_PER_WEEK,
                            dayOffset,
                            disabled: mutationsDisabled,
                            mealKey: meal.key,
                            mealSlot: meal.mealSlot,
                            onChangeMealSlot: (slot: MealSlot) => assignMealSlot(meal.key, slot),
                            onCopy: () => { setDuplicateTarget(meal); setDuplicateDays([]); },
                            onRemove: () => removeMeal(meal.key),
                            removeLabel: `Remove ${mealName(meal) ?? "meal"} from ${dayName}`,
                          };
                          if (meal.recipeId === null) {
                            return <SimpleMealCard {...card} key={meal.key} meal={meal.simple} onChange={(simple) => changeSimpleMeal(meal.key, simple)} />;
                          }
                          const servingsInput = servingsInputs[meal.key] ?? String(meal.plannedServings ?? "");
                          return (
                            <PlannedMealCard
                              {...card}
                              key={meal.key}
                              onChangeServings={(value) => changePlannedServings(meal.key, value)}
                              recipe={recipeById.get(meal.recipeId)}
                              recipeId={meal.recipeId}
                              servingsInput={servingsInput}
                              servingsInvalid={!validServingsInput(servingsInput)}
                              weekStart={weekStart}
                            />
                          );
                        })}
                      </ol>
                    ) : null}
                    <button
                      aria-label={quickRecipe ? `Plan here on ${dayName}` : `Add a meal to ${dayName}`}
                      className={`flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl text-sm font-bold lg:min-h-9 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50 ${dayMeals.length === 0 ? "flex-1 border-2 border-dashed py-3.5" : ""} ${quickRecipe ? "border-[#b98a2c] bg-[#ecc068] text-[#1c2c24] hover:bg-[#f6d28a]" : "border-[#5d3e48]/20 text-[#1d4435] hover:border-[#5d3e48]/50 hover:bg-white/60"}`}
                      data-add-meal-day={dayOffset}
                      data-first-use-target="meal-planner"
                      disabled={addMealDisabled}
                      onClick={() => quickRecipe ? placeQuickRecipe(dayOffset) : setPickerTarget({ dayOffset, mealSlot: "dinner" })}
                      type="button"
                    >
                      {quickRecipe ? "Plan here" : "+ Add"}
                    </button>
                  </div>
                </div>
                <Plank slim />
              </section>
            );
          })}
        </div>
      )}
      {planReady && draftMeals.length >= MAX_MEALS_PER_WEEK ? (
        <p className="text-sm font-semibold text-[#6f7a71]" role="status">
          Maximum of 70 meals reached for this week.
        </p>
      ) : null}

      <MealRecipeDialog
        dayLabel={
          pickerTarget === null
            ? ""
            : dayFormatter.format(weekDates[pickerTarget.dayOffset])
        }
        mealSlot={pickerTarget?.mealSlot ?? "dinner"}
        onAdd={(recipeId) => addMeal({ recipeId })}
        onAddSimple={(simple) => addMeal({ recipeId: null, simple })}
        onChangeMealSlot={(mealSlot) => setPickerTarget((current) => current && { ...current, mealSlot })}
        onClose={() => setPickerTarget(null)}
        open={pickerTarget !== null}
        recipes={recipes}
      />
      <dialog
        aria-labelledby="duplicate-meal-title"
        className="pantry-dialog pantry-dialog-compact"
        onClose={() => { setDuplicateTarget(null); setDuplicateDays([]); }}
        ref={duplicateDialogRef}
      >
        <DialogHeader closeLabel="Close copy meal dialog" onClose={() => duplicateDialogRef.current?.close()} title="Copy meal to days" titleId="duplicate-meal-title" tone="planner" />
        <div className="p-5 sm:p-7">
        {duplicateTarget ? (
          <>
            <p className="text-sm font-semibold text-[#4e5c52]">
              {mealName(duplicateTarget) ?? "Meal"} · {duplicateTarget.mealSlot ? mealSlotLabel(duplicateTarget.mealSlot) : "No meal type"}
            </p>
            <fieldset className="mt-5 grid grid-cols-2 gap-2">
              <legend className="mb-2 text-sm font-bold">Choose destination days</legend>
              {weekDates.map((date, dayOffset) => {
                const unavailable = dayOffset === duplicateTarget.dayOffset ||
                  isPlannedAlready(draftMeals, duplicateTarget, dayOffset);
                return (
                  <label className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-semibold ${unavailable ? "border-[#ebe9e1] text-[#a0a69e]" : "border-[#d8d3c8] bg-white"}`} key={dayOffset}>
                    <input
                      checked={duplicateDays.includes(dayOffset)}
                      disabled={unavailable}
                      onChange={(event) => setDuplicateDays((current) =>
                        event.target.checked
                          ? [...current, dayOffset]
                          : current.filter((selected) => selected !== dayOffset),
                      )}
                      type="checkbox"
                    />
                    {dayFormatter.format(date)}
                  </label>
                );
              })}
            </fieldset>
            <p className="mt-3 text-xs text-[#69736b]">
              {MAX_MEALS_PER_WEEK - draftMeals.length} meal {MAX_MEALS_PER_WEEK - draftMeals.length === 1 ? "space" : "spaces"} left this week.
            </p>
            {duplicateDays.length > MAX_MEALS_PER_WEEK - draftMeals.length ? (
              <p className="mt-2 text-sm font-semibold text-red-800" role="alert">Choose fewer days to stay within the 70-meal limit.</p>
            ) : null}
          </>
        ) : null}
        <div className="mt-6 flex justify-end gap-2">
          <button className="pantry-button-secondary" onClick={() => duplicateDialogRef.current?.close()} type="button">Cancel</button>
          <button
            className="pantry-button-primary"
            disabled={duplicateDays.length === 0 || duplicateDays.length > MAX_MEALS_PER_WEEK - draftMeals.length}
            onClick={duplicateMeal}
            type="button"
          >
            Copy to {duplicateDays.length} {duplicateDays.length === 1 ? "day" : "days"}
          </button>
        </div>
        </div>
      </dialog>
    </div>
  );
}
