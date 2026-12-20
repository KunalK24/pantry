"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import MealRecipeDialog, {
  type MealPlannerRecipe,
} from "@/components/MealRecipeDialog";
import RemoveIcon from "@/components/RemoveIcon";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import { isMealSlot, MEAL_SLOTS, mealSlotLabel, type MealSlot } from "@/lib/meal-slots";
import { duplicateMealAcrossDays, type PlannerDraftMeal } from "@/lib/meal-planner-draft";
import {
  formatLocalDate,
  getLocalWeekStart,
  getWeekDates,
  resolveWeekStart,
  shiftWeek,
} from "@/lib/week";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";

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
};

type PlanLoadState = "loading" | "ready" | "error";
type RecipeLoadState = "loading" | "ready" | "error";

const MAX_MEALS_PER_WEEK = 70;
const MAX_SERVINGS = 10_000;

function validServingsInput(value: string) {
  return value === "" || (/^[1-9]\d*$/u.test(value) && Number(value) <= MAX_SERVINGS);
}

const dayFormatter = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isRecipe(value: unknown): value is MealPlannerRecipe {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "mealType" in value &&
    (value.mealType === null ||
      (typeof value.mealType === "string" &&
        ["breakfast", "lunch", "dinner", "snack", "dessert"].includes(value.mealType))) &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string" &&
    "imageUrl" in value && isNullableString(value.imageUrl) &&
    "timeMinutes" in value && (typeof value.timeMinutes === "number" || value.timeMinutes === null) &&
    "servings" in value &&
    (value.servings === null ||
      (typeof value.servings === "number" && Number.isInteger(value.servings) && value.servings >= 1 && value.servings <= MAX_SERVINGS)) &&
    "ingredients" in value &&
    Array.isArray(value.ingredients) &&
    value.ingredients.every(
      (ingredient) =>
        typeof ingredient === "object" &&
        ingredient !== null &&
        "name" in ingredient &&
        typeof ingredient.name === "string" &&
        "quantity" in ingredient &&
        isNullableString(ingredient.quantity) &&
        "unit" in ingredient &&
        isNullableString(ingredient.unit),
    )
  );
}

function isRecipeResponse(
  value: unknown,
): value is { recipes: MealPlannerRecipe[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "recipes" in value &&
    Array.isArray(value.recipes) &&
    value.recipes.every(isRecipe)
  );
}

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
    value.meals.every(isWeeklyPlanMeal)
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
  return (plan?.meals ?? []).map((meal) => ({
    key: meal.id,
    recipeId: meal.recipeId,
    dayOffset: meal.dayOffset,
    mealSlot: meal.mealSlot,
    plannedServings: meal.plannedServings,
  }));
}

function toPlanInput(
  meals: PlannerDraftMeal[],
  recipeById: ReadonlyMap<string, MealPlannerRecipe>,
) {
  return meals.flatMap((meal, index, allMeals) => {
    const position = allMeals
      .slice(0, index)
      .filter((candidate) => candidate.dayOffset === meal.dayOffset).length;
    const recipe = recipeById.get(meal.recipeId);

    return [{
      recipeId: meal.recipeId,
      dayOffset: meal.dayOffset,
      position,
      mealSlot: meal.mealSlot,
      // A recipe whose yield was removed after planning now counts as one full batch.
      plannedServings: recipe && !recipe.servings ? null : meal.plannedServings,
    }];
  });
}

function PlannedRecipeDetails({
  recipe,
  recipeId,
  weekStart,
}: {
  recipe: MealPlannerRecipe | undefined;
  recipeId: string;
  weekStart: string;
}) {
  return (
    <div className="min-w-0 w-full flex-1">
      <Link
        className="break-words rounded-sm [font-family:Georgia,serif] text-base font-bold leading-snug text-[#24342b] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
        href={`/recipes/${recipeId}?from=meal-planner&week=${weekStart}`}
      >
        {recipe?.name ?? "Recipe details unavailable"}
      </Link>
      {recipe ? (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#78837b]">
          {recipe.timeMinutes !== null ? <span>◷ {recipe.timeMinutes} min</span> : null}
          <span>
            {recipe.ingredients.length} {recipe.ingredients.length === 1 ? "ingredient" : "ingredients"}
          </span>
          {recipe.servings ? <span>Recipe yields {recipe.servings}</span> : null}
        </p>
      ) : null}
    </div>
  );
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
  const cachedRecipes = peekClientCache("/api/recipes", isRecipeResponse)?.recipes;
  const cachedPlan = peekClientCache(`/api/weekly-plans/${weekStart}`, isWeeklyPlanResponse);
  const [recipes, setRecipes] = useState<MealPlannerRecipe[]>(() => cachedRecipes ?? []);
  const [recipeLoadState, setRecipeLoadState] =
    useState<RecipeLoadState>(() => cachedRecipes ? "ready" : "loading");
  const [recipeRequestNumber, setRecipeRequestNumber] = useState(0);
  const [draftMeals, setDraftMeals] = useState<PlannerDraftMeal[]>(() => toDraftMeals(cachedPlan?.plan ?? null));
  const [servingsInputs, setServingsInputs] = useState<Record<string, string>>({});
  const [planLoadState, setPlanLoadState] = useState<PlanLoadState>(() => cachedPlan ? "ready" : "loading");
  const [loadedWeek, setLoadedWeek] = useState<string | null>(() => cachedPlan ? weekStart : null);
  const [planRevision, setPlanRevision] = useState<number | null>(() => cachedPlan?.plan?.revision ?? null);
  const [planRequestNumber, setPlanRequestNumber] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [placementNotice, setPlacementNotice] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<{
    dayOffset: number;
    mealSlot: MealSlot;
  } | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<PlannerDraftMeal | null>(null);
  const [duplicateDays, setDuplicateDays] = useState<number[]>([]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const duplicateDialogRef = useRef<HTMLDialogElement>(null);
  const recipesRef = useRef<MealPlannerRecipe[]>(cachedRecipes ?? []);
  const recipesReadyRef = useRef(Boolean(cachedRecipes));
  const planReadyRef = useRef(Boolean(cachedPlan));
  const dirtyRef = useRef(false);
  const hasInvalidServings = draftMeals.some((meal) =>
    !validServingsInput(servingsInputs[meal.key] ?? String(meal.plannedServings ?? "")),
  );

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

    clientFetch("/api/recipes", { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isRecipeResponse(payload)) {
          throw new Error("Unable to load recipes");
        }

        setRecipes(payload.recipes);
        recipesRef.current = payload.recipes;
        recipesReadyRef.current = true;
        setRecipeLoadState("ready");

        if (planReadyRef.current) {
          const recipeIds = new Set(payload.recipes.map((recipe) => recipe.id));

          setDraftMeals((current) => {
            const available = current.filter((meal) =>
              recipeIds.has(meal.recipeId),
            );

            if (available.length !== current.length) {
              dirtyRef.current = true;
    setDirty(true);
            }
            return available;
          });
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
          ? loadedMeals.filter((meal) => recipeIds.has(meal.recipeId))
          : loadedMeals;

        if (dirtyRef.current) {
          return;
        }
        planReadyRef.current = true;
        setDraftMeals(availableMeals);
        setServingsInputs({});
        setPlanRevision(payload.plan?.revision ?? null);
        dirtyRef.current = availableMeals.length !== loadedMeals.length;
        setDirty(dirtyRef.current);
        setSaveError(null);
        setPickerTarget(null);
        setLoadedWeek(weekStart);
        setPlanLoadState("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        planReadyRef.current = false;
        setLoadedWeek(weekStart);
        setPlanLoadState("error");
      });

    return () => controller.abort();
  }, [planRequestNumber, weekStart]);

  useUnsavedChangesWarning(dirty);

  const recipeById = useMemo(
    () => new Map(recipes.map((recipe) => [recipe.id, recipe])),
    [recipes],
  );
  const quickRecipe = requestedRecipeId ? recipeById.get(requestedRecipeId) : null;

  function clearQuickRecipe() {
    router.replace(`/meal-planner?week=${weekStart}${guideQuery}`);
  }

  const savePlan = useCallback(async () => {
    if (planLoadState !== "ready" || loadedWeek !== weekStart || saving) {
      return false;
    }

    if (draftMeals.length > MAX_MEALS_PER_WEEK) {
      setSaveError("A weekly plan can have at most 70 meals.");
      return false;
    }
    if (hasInvalidServings) {
      setSaveError("Enter 1 to 10,000 planned servings, or leave the field empty for one recipe batch.");
      return false;
    }

    setSaving(true);
    setSaveError(null);

    try {
      const response = await clientFetch(`/api/weekly-plans/${weekStart}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meals: toPlanInput(draftMeals, recipeById), expectedRevision: planRevision }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (response.status === 409) {
        setSaveError("This plan changed elsewhere. Reload the week before saving.");
        return false;
      }
      if (!response.ok || !isWeeklyPlanResponse(payload) || !payload.plan) {
        throw new Error("Unable to save weekly plan");
      }

      setDraftMeals(toDraftMeals(payload.plan));
      setServingsInputs({});
      setPlanRevision(payload.plan.revision);
      dirtyRef.current = false;
    setDirty(false);
      return true;
    } catch {
      setSaveError("Unable to save plan. Your changes are still here.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [draftMeals, hasInvalidServings, loadedWeek, planLoadState, planRevision, recipeById, saving, weekStart]);

  function navigateToWeek(nextWeek: string) {
    if (nextWeek === weekStart) {
      return;
    }

    if (dirty && !window.confirm("Discard unsaved changes and change weeks?")) {
      return;
    }

    planReadyRef.current = false;
    setPlanLoadState("loading");
    setLoadedWeek(null);
    setPlanRevision(null);
    setDraftMeals([]);
    setServingsInputs({});
    dirtyRef.current = false;
    setDirty(false);
    setSaveError(null);
    setPickerTarget(null);
    setDuplicateTarget(null);
    router.push(`/meal-planner?week=${nextWeek}${requestedRecipeId ? `&recipeId=${encodeURIComponent(requestedRecipeId)}` : ""}${guideQuery}`);
  }

  function addMeal(recipeId: string) {
    if (
      pickerTarget === null ||
      saving ||
      draftMeals.length >= MAX_MEALS_PER_WEEK
    ) {
      return;
    }

    setDraftMeals((current) => [
      ...current,
      {
        key: crypto.randomUUID(),
        recipeId,
        dayOffset: pickerTarget.dayOffset,
        mealSlot: pickerTarget.mealSlot,
        plannedServings: null,
      },
    ]);
    dirtyRef.current = true;
    setDirty(true);
    setSaveError(null);
    setPickerTarget(null);
  }

  function placeQuickRecipe(dayOffset: number, mealSlot: MealSlot) {
    if (!quickRecipe || saving || planLoadState !== "ready" || loadedWeek !== weekStart || draftMeals.length >= MAX_MEALS_PER_WEEK) {
      return;
    }
    setDraftMeals((current) => [...current, {
      key: crypto.randomUUID(), recipeId: quickRecipe.id, dayOffset, mealSlot, plannedServings: null,
    }]);
    dirtyRef.current = true;
    setDirty(true);
    setSaveError(null);
    setPlacementNotice(`${quickRecipe.name} added to ${mealSlotLabel(mealSlot)} on ${dayFormatter.format(weekDates[dayOffset])}. Save your plan to keep it.`);
    clearQuickRecipe();
  }

  function assignMealSlot(key: string, mealSlot: MealSlot) {
    if (saving) {
      return;
    }

    setDraftMeals((current) => current.map((meal) =>
      meal.key === key ? { ...meal, mealSlot } : meal,
    ));
    dirtyRef.current = true;
    setDirty(true);
    setSaveError(null);
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(
        `[data-meal-remove-key="${key}"]`,
      )?.focus();
    });
  }

  function changePlannedServings(key: string, rawValue: string) {
    if (saving) {return;}
    setServingsInputs((current) => ({ ...current, [key]: rawValue }));
    if (!validServingsInput(rawValue)) {return;}
    const plannedServings = rawValue === "" ? null : Number(rawValue);
    setDraftMeals((current) => current.map((meal) =>
      meal.key === key ? { ...meal, plannedServings } : meal,
    ));
    dirtyRef.current = true;
    setDirty(true);
    setSaveError(null);
  }

  function plannedServingsField(meal: PlannerDraftMeal) {
    const recipe = recipeById.get(meal.recipeId);
    if (recipe ? !recipe.servings : meal.plannedServings === null) {
      return <p className="text-xs text-[#69766c]">One recipe batch. Add a recipe yield to plan servings.</p>;
    }
    const value = servingsInputs[meal.key] ?? String(meal.plannedServings ?? "");
    const invalid = !validServingsInput(value);
    return (
      <div className="min-w-0">
        <label className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#526258]">
          Planned servings
          <input
            aria-invalid={invalid}
            className="h-9 w-20 rounded-lg border border-[#ded9cf] bg-white px-2 text-sm text-[#24342b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
            disabled={mutationsDisabled}
            inputMode="numeric"
            max={MAX_SERVINGS}
            min={1}
            onChange={(event) => changePlannedServings(meal.key, event.target.value)}
            type="number"
            value={value}
          />
        </label>
        <p className={`mt-1 text-xs ${invalid ? "text-red-800" : "text-[#78837b]"}`}>
          {invalid ? "Enter 1 to 10,000, or leave blank." : recipe?.servings
            ? `Blank uses one batch (${recipe.servings} servings).`
            : "This recipe needs a yield before planned servings can scale it. Clear the field to use one batch."}
        </p>
      </div>
    );
  }

  function removeMeal(key: string) {
    if (saving) {
      return;
    }

    const removedMeal = draftMeals.find((meal) => meal.key === key);
    if (!removedMeal) {
      return;
    }
    const dayMeals = [
      ...MEAL_SLOTS.flatMap((slot) => draftMeals.filter((meal) =>
        meal.dayOffset === removedMeal.dayOffset && meal.mealSlot === slot,
      )),
      ...draftMeals.filter((meal) =>
        meal.dayOffset === removedMeal.dayOffset && meal.mealSlot === null,
      ),
    ];
    const removedIndex = dayMeals.findIndex((meal) => meal.key === key);

    setDraftMeals((current) => current.filter((meal) => meal.key !== key));
    dirtyRef.current = true;
    setDirty(true);
    setSaveError(null);
    requestAnimationFrame(() => {
      const removeButtons = document.querySelectorAll<HTMLButtonElement>(
        `[data-meal-remove-day="${removedMeal.dayOffset}"]`,
      );
      const target =
        removeButtons[removedIndex] ??
        removeButtons[removedIndex - 1] ??
        document.querySelector<HTMLButtonElement>(
          `[data-add-meal-day="${removedMeal.dayOffset}"][data-add-meal-slot="${removedMeal.mealSlot ?? "breakfast"}"]`,
        );
      target?.focus();
    });
  }

  function duplicateMeal() {
    if (!duplicateTarget || saving || !planReadyRef.current ||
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
      setDraftMeals(result.meals);
      dirtyRef.current = true;
      setDirty(true);
      setSaveError(null);
      setPlacementNotice(`Copied ${recipeById.get(duplicateTarget.recipeId)?.name ?? "meal"} to ${result.added} ${result.added === 1 ? "day" : "days"}. Save your plan to keep it.`);
    }
    setDuplicateTarget(null);
    setDuplicateDays([]);
  }

  async function addWeekToGroceryList() {
    if (hasInvalidServings) {
      setSaveError("Correct planned servings before adding this week to your grocery list.");
      return;
    }
    if (dirty && !(await savePlan())) {
      return;
    }

    router.push(`/grocery-list?importWeek=${weekStart}${guideQuery}`);
  }

  const planReady = planLoadState === "ready" && loadedWeek === weekStart;
  const visiblePlanLoadState =
    loadedWeek === weekStart ? planLoadState : "loading";
  const hasLoadError =
    visiblePlanLoadState === "error" || recipeLoadState === "error";
  const mutationsDisabled = saving || !planReady;
  const addMealDisabled =
    mutationsDisabled ||
    recipeLoadState !== "ready" ||
    recipes.length === 0 ||
    draftMeals.length >= MAX_MEALS_PER_WEEK;
  const groceryDisabled =
    !planReady ||
    recipeLoadState !== "ready" ||
    hasLoadError ||
    saving ||
    draftMeals.length === 0;
  const currentWeekStart = formatLocalDate(getLocalWeekStart());
  const isCurrentWeek = weekStart === currentWeekStart;
  const todayDateKey = formatLocalDate(new Date());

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
    <div className="space-y-7">
      {quickRecipe ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#b8d3bd] bg-[#e8f0e8] p-4"><div><p className="font-bold text-[#24342b]">Plan {quickRecipe.name}</p><p className="mt-1 text-sm text-[#526354]">Choose a day and meal below, then select Plan here. Save your plan when you finish.</p></div><button className="min-h-10 rounded-lg px-3 text-sm font-bold text-[#35644f] hover:bg-white/60" onClick={clearQuickRecipe} type="button">Cancel</button></div> : requestedRecipeId && recipeLoadState === "ready" ? <div className="flex flex-wrap items-center gap-3" role="alert"><p className="text-sm text-red-800">That recipe is no longer available.</p><button className="text-sm font-bold text-[#35644f] underline" onClick={clearQuickRecipe} type="button">Choose another recipe</button></div> : null}
      {placementNotice && dirty ? <p className="text-sm font-semibold text-[#35644f]" role="status">{placementNotice}</p> : null}
      <section
        aria-label="Choose planning week"
        className="rounded-[1.5rem] border border-[#e2e4da] bg-white px-4 py-5 shadow-[0_12px_32px_rgba(36,52,43,0.04)] sm:px-6"
      >
        <div className="flex items-center justify-between gap-3">
          <button
            aria-label="Previous week"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#ded9cf] text-xl text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={saving}
            onClick={() => navigateToWeek(shiftWeek(weekStart, -1))}
            title="Previous week"
            type="button"
          >
            <span aria-hidden="true">←</span>
          </button>
          <div className="min-w-0 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#78837b]">
              {isCurrentWeek ? "This week" : "Planning week"}
            </p>
            <p className="mt-1 [font-family:Georgia,serif] text-lg font-bold leading-tight text-[#24342b] sm:text-2xl">
              {dateFormatter.format(weekDates[0])} – {dateFormatter.format(weekDates[6])}
            </p>
          </div>
          <button
            aria-label="Next week"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#ded9cf] text-xl text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={saving}
            onClick={() => navigateToWeek(shiftWeek(weekStart, 1))}
            title="Next week"
            type="button"
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>
      <div
        aria-label="Plan actions"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2e4da] bg-[#fbfaf6] px-4 py-3 shadow-[0_8px_24px_rgba(36,52,43,0.06)] lg:sticky lg:z-20"
        style={{ top: headerHeight + 8 }}
      >
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span
              aria-live="polite"
              className={`font-semibold ${dirty ? "text-[#9b5f34]" : "text-[#35644f]"}`}
            >
              {dirty ? "Unsaved changes to this week" : planReady ? "Plan saved" : ""}
            </span>
            {!isCurrentWeek ? (
              <button
                className="rounded-md font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
                disabled={saving}
                onClick={() => navigateToWeek(currentWeekStart)}
                type="button"
              >
                Go to this week
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              className="pantry-button-secondary"
              disabled={!dirty || !planReady || saving}
              onClick={() => void savePlan()}
              type="button"
            >
              {saving ? "Saving..." : "Save plan"}
            </button>
            <button
              className="pantry-button-primary"
              disabled={groceryDisabled}
              onClick={() => void addWeekToGroceryList()}
              type="button"
            >
              Add week to grocery list
            </button>
          </div>
      </div>

      {saveError && planReady ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">{saveError}</p>
          <button
            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 disabled:opacity-50"
            disabled={saving}
            onClick={() => void savePlan()}
            type="button"
          >
            Try again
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
          <Link className="font-bold text-[#35644f] underline" href="/recipes">
            Create a recipe
          </Link>{" "}
          before planning meals.
        </p>
      ) : null}

      {visiblePlanLoadState === "error" ? (
        <div className="space-y-3" role="alert">
          <p className="text-sm font-semibold text-red-800">
            Unable to load this weekly plan.
          </p>
          <button
            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
            onClick={() => {
              planReadyRef.current = false;
              setPlanLoadState(loadedWeek === weekStart ? "ready" : "loading");
              if (loadedWeek !== weekStart) {
                setLoadedWeek(null);
              }
              invalidateClientCache([`/api/weekly-plans/${weekStart}`]);
              setPlanRequestNumber((current) => current + 1);
            }}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : (
        <ol className="space-y-4 xl:grid xl:grid-cols-7 xl:gap-2 xl:space-y-0">
          {weekDates.map((date, dayOffset) => {
            const dayMeals = draftMeals.filter(
              (meal) => meal.dayOffset === dayOffset,
            );
            const dayName = dayFormatter.format(date);
            const isToday = formatLocalDate(date) === todayDateKey;

            return (
              <li
                className={`min-w-0 rounded-[1.5rem] border bg-white p-4 shadow-[0_8px_24px_rgba(36,52,43,0.04)] sm:p-5 xl:rounded-xl xl:p-2.5 ${isToday ? "border-[#8bb69a] ring-1 ring-[#dcebdd]" : "border-[#e2e4da]"}`}
                key={date.toISOString()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-[#ebe9e1] pb-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#78837b]">
                      {dayName}
                      {isToday ? <span className="rounded-full bg-[#e8f0e8] px-2 py-0.5 text-[0.625rem] text-[#35644f]">Today</span> : null}
                    </p>
                    <h2 className="mt-1 [font-family:Georgia,serif] text-[1.75rem] font-bold leading-tight text-[#24342b] xl:text-lg">
                      {dateFormatter.format(date)}
                    </h2>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:mt-2 xl:grid-cols-1 xl:gap-2">
                  {MEAL_SLOTS.map((slot) => {
                    const slotMeals = dayMeals.filter((meal) => meal.mealSlot === slot);
                    const slotLabel = mealSlotLabel(slot);

                    return (
                      <section aria-label={`${slotLabel} on ${dayName}`} className="min-w-0 rounded-xl border border-[#e7e7df] bg-[#fbfaf6] p-3 xl:p-2" key={slot}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#69766c]">{slotLabel}</h3>
                          <button
                            aria-label={`Add ${slotLabel.toLowerCase()} to ${dayName}`}
                            className="min-h-9 rounded-lg bg-[#e8f0e8] px-3 text-xs font-bold text-[#35644f] transition-colors hover:bg-[#dcebdd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
                            data-add-meal-day={dayOffset}
                            data-add-meal-slot={slot}
                            data-first-use-target="meal-planner"
                            disabled={addMealDisabled}
                            onClick={() => quickRecipe ? placeQuickRecipe(dayOffset, slot) : setPickerTarget({ dayOffset, mealSlot: slot })}
                            type="button"
                          >
                            {quickRecipe ? "Plan here" : "+ Add"}
                          </button>
                        </div>
                        {slotMeals.length === 0 ? (
                          <p className="mt-2 text-sm text-[#9aa49c]">No meal planned</p>
                        ) : (
                          <ol className="mt-3 space-y-2">
                            {slotMeals.map((meal) => (
                              <li className="flex min-w-0 items-start gap-3 rounded-lg bg-white p-3 xl:flex-col xl:items-stretch xl:gap-2 xl:p-2" key={meal.key}>
                                <RecipeThumbnail className="h-16 w-16 shrink-0 xl:hidden" id={meal.recipeId} imageUrl={recipeById.get(meal.recipeId)?.imageUrl} name={recipeById.get(meal.recipeId)?.name ?? "Recipe"} />
                                <div className="min-w-0 flex-1 xl:w-full">
                                  <PlannedRecipeDetails recipe={recipeById.get(meal.recipeId)} recipeId={meal.recipeId} weekStart={weekStart} />
                                  <div className="mt-2">{plannedServingsField(meal)}</div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                <button
                                  aria-label={`Copy ${recipeById.get(meal.recipeId)?.name ?? "meal"} to other days`}
                                  className="min-h-9 rounded-lg px-2 text-xs font-bold text-[#35644f] transition-colors hover:bg-[#e8f0e8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={mutationsDisabled || draftMeals.length >= MAX_MEALS_PER_WEEK}
                                  onClick={() => { setDuplicateTarget(meal); setDuplicateDays([]); }}
                                  type="button"
                                >
                                  Copy
                                </button>
                                <button
                                  aria-label={`Remove ${recipeById.get(meal.recipeId)?.name ?? "meal"} from ${slotLabel.toLowerCase()} on ${dayName}`}
                                  className="flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-[#9b4f40] transition-colors hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:cursor-not-allowed disabled:opacity-50"
                                  data-meal-remove-day={dayOffset}
                                  data-meal-remove-key={meal.key}
                                  disabled={mutationsDisabled}
                                  onClick={() => removeMeal(meal.key)}
                                  title="Remove meal"
                                  type="button"
                                >
                                  <RemoveIcon className="h-4 w-4" />
                                </button>
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </section>
                    );
                  })}
                </div>
                {dayMeals.some((meal) => meal.mealSlot === null) ? (
                  <section className="mt-3 rounded-xl border border-[#ead8bd] bg-[#fff7e9] p-3">
                    <h3 className="text-sm font-bold text-[#71502b]">Unassigned meals from an earlier plan</h3>
                    <p className="mt-1 text-xs text-[#71502b]">Choose a meal type to place each recipe.</p>
                    <ul className="mt-3 space-y-2">
                      {dayMeals.filter((meal) => meal.mealSlot === null).map((meal) => (
                        <li className="flex flex-wrap items-start gap-3 rounded-lg bg-white p-3" key={meal.key}>
                          <RecipeThumbnail className="h-12 w-12" id={meal.recipeId} imageUrl={recipeById.get(meal.recipeId)?.imageUrl} name={recipeById.get(meal.recipeId)?.name ?? "Recipe"} />
                          <div className="min-w-0 flex-1">
                            <PlannedRecipeDetails recipe={recipeById.get(meal.recipeId)} recipeId={meal.recipeId} weekStart={weekStart} />
                            <div className="mt-2">{plannedServingsField(meal)}</div>
                          </div>
                          <select
                            aria-label={`Meal type for ${recipeById.get(meal.recipeId)?.name ?? "meal"} on ${dayName}`}
                            className="min-h-9 rounded-lg border border-[#ded9cf] bg-white px-2 text-sm text-[#24342b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
                            defaultValue=""
                            disabled={mutationsDisabled}
                            onChange={(event) => {
                              if (isMealSlot(event.target.value)) {
                                assignMealSlot(meal.key, event.target.value);
                              }
                            }}
                          >
                            <option disabled value="">Choose type</option>
                            {MEAL_SLOTS.map((slot) => <option key={slot} value={slot}>{mealSlotLabel(slot)}</option>)}
                          </select>
                          <button
                            aria-label={`Remove ${recipeById.get(meal.recipeId)?.name ?? "meal"} from ${dayName}`}
                            className="flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[#9b4f40] hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:opacity-50"
                            data-meal-remove-day={dayOffset}
                            disabled={mutationsDisabled}
                            onClick={() => removeMeal(meal.key)}
                            title="Remove meal"
                            type="button"
                          >
                            <RemoveIcon className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </li>
            );
          })}
        </ol>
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
            : `${pickerTarget.mealSlot} on ${dayFormatter.format(weekDates[pickerTarget.dayOffset])}`
        }
        onAdd={addMeal}
        onClose={() => setPickerTarget(null)}
        open={pickerTarget !== null}
        recipes={recipes}
      />
      <dialog
        aria-labelledby="duplicate-meal-title"
        className="pantry-dialog pantry-dialog-compact pantry-dialog-inset"
        onClose={() => { setDuplicateTarget(null); setDuplicateDays([]); }}
        ref={duplicateDialogRef}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="[font-family:Georgia,serif] text-2xl font-bold" id="duplicate-meal-title">Copy meal to days</h2>
          <button aria-label="Close copy meal dialog" className="pantry-dialog-close" onClick={() => duplicateDialogRef.current?.close()} type="button">Close</button>
        </div>
        {duplicateTarget ? (
          <>
            <p className="mt-2 text-sm text-[#69736b]">
              {recipeById.get(duplicateTarget.recipeId)?.name ?? "Meal"} · {duplicateTarget.mealSlot ? mealSlotLabel(duplicateTarget.mealSlot) : "Unassigned"}
            </p>
            <fieldset className="mt-5 grid grid-cols-2 gap-2">
              <legend className="mb-2 text-sm font-bold">Choose destination days</legend>
              {weekDates.map((date, dayOffset) => {
                const unavailable = dayOffset === duplicateTarget.dayOffset ||
                  draftMeals.some((meal) =>
                    meal.dayOffset === dayOffset &&
                    meal.recipeId === duplicateTarget.recipeId &&
                    meal.mealSlot === duplicateTarget.mealSlot,
                  );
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
            disabled={duplicateDays.length === 0 || duplicateDays.length > MAX_MEALS_PER_WEEK - draftMeals.length || saving}
            onClick={duplicateMeal}
            type="button"
          >
            Copy to {duplicateDays.length} {duplicateDays.length === 1 ? "day" : "days"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
