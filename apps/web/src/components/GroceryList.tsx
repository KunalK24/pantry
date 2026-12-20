"use client";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import GroceryTransferDialog, { type ReviewedTransferItem } from "@/components/GroceryTransferDialog";
import PantryPickerDialog, {
  type PantryPickerLoadState,
  type PantryPickerOption,
} from "@/components/PantryPickerDialog";
import RemoveIcon from "@/components/RemoveIcon";
import RecipeRecommendationsDialog from "@/components/RecipeRecommendationsDialog";
import RecipePickerDialog, {
  type RecipePickerLoadState,
  type RecipePickerOption,
} from "@/components/RecipePickerDialog";
import {
  calculateGroceryLines,
  calculateRecipeRecommendations,
  combineCompatibleIngredientQuantities,
  formatIngredientQuantity,
  type GroceryLineCalculation,
} from "@/lib/grocery-list";
import { groceryDraftFingerprint, isOlderGroceryRevision, withSavedGroceryCheck } from "@/lib/grocery-draft-state";
import { groceryRecipeMultipliers } from "@/lib/grocery-serving-multipliers";
import { normalizeGroceryIngredientName, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { parseLocalDate } from "@/lib/week";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";

type RecipeSource = "MANUAL" | "WEEKLY_PLAN";
type RecipeOccurrence = { recipeId: string; source: RecipeSource; plannedServings: number | null };

type PersistedGroceryItem = {
  lineKey: string;
  purchaseInstanceId?: string;
  transferred?: boolean;
  name: string;
  baseQuantity: string;
  baseUnit: string;
  quantityOverride: string | null;
  unitOverride: string | null;
  checked: boolean;
  dismissed: boolean;
  pantryItemId: string | null;
};

type PersistedGroceryList = {
  id: string;
  name: string;
  revision: number;
  shoppingCycle: number;
  importedWeeklyPlanId: string | null;
  updatedAt: string;
  recipes: RecipeOccurrence[];
  items: PersistedGroceryItem[];
};

type GroceryListSummary = {
  id: string;
  name: string;
  updatedAt: string;
  itemCount: number;
};

type GroceryListSnapshot = {
  importedWeeklyPlanId: string | null;
  recipes: RecipeOccurrence[];
  items: PersistedGroceryItem[];
};

function isCheckedResponse(value: unknown): value is { lineKey: string; checked: boolean; revision: number } {
  return typeof value === "object" && value !== null &&
    "lineKey" in value && typeof value.lineKey === "string" &&
    "checked" in value && typeof value.checked === "boolean" &&
    "revision" in value && typeof value.revision === "number" && Number.isSafeInteger(value.revision);
}

function isPantryItemsResponse(value: unknown): value is { items: PantryPickerOption[] } {
  return typeof value === "object" && value !== null && "items" in value &&
    Array.isArray(value.items) && value.items.every((item) =>
      typeof item === "object" && item !== null &&
      "id" in item && typeof item.id === "string" &&
      "name" in item && typeof item.name === "string" &&
      "quantity" in item && (typeof item.quantity === "string" || item.quantity === null) &&
      "unit" in item && (typeof item.unit === "string" || item.unit === null) &&
      "updatedAt" in item && typeof item.updatedAt === "string");
}

type WeeklyPlan = {
  id: string;
  weekStart: string;
  updatedAt: string;
  meals: Array<{
    id: string;
    recipeId: string;
    dayOffset: number;
    position: number;
    plannedServings: number | null;
  }>;
};

type LineState = {
  baseQuantity: string;
  baseUnit: string;
  quantity: string;
  unit: string;
  checked: boolean;
  dismissed: boolean;
};

type LoadState = "loading" | "ready" | "error";

const MAX_GROCERY_RECIPES = 200;
const MAX_GROCERY_ITEMS = 1000;

function groceryLimitError(recipeCount: number, itemCount: number) {
  if (recipeCount > MAX_GROCERY_RECIPES) {
    return "A grocery list can have at most 200 recipe selections.";
  }
  if (itemCount > MAX_GROCERY_ITEMS) {
    return "A grocery list can have at most 1000 items.";
  }
  return null;
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isRecipeOccurrence(value: unknown): value is RecipeOccurrence {
  return (
    typeof value === "object" &&
    value !== null &&
    "recipeId" in value &&
    typeof value.recipeId === "string" &&
    "source" in value &&
    (value.source === "MANUAL" || value.source === "WEEKLY_PLAN") &&
    "plannedServings" in value &&
    (value.plannedServings === null ||
      (typeof value.plannedServings === "number" && Number.isInteger(value.plannedServings) && value.plannedServings >= 1 && value.plannedServings <= 10_000))
  );
}

function isPersistedGroceryItem(value: unknown): value is PersistedGroceryItem {
  return (
    typeof value === "object" &&
    value !== null &&
    "lineKey" in value &&
    typeof value.lineKey === "string" &&
    "purchaseInstanceId" in value && typeof value.purchaseInstanceId === "string" &&
    "transferred" in value && typeof value.transferred === "boolean" &&
    "name" in value &&
    typeof value.name === "string" &&
    "baseQuantity" in value &&
    typeof value.baseQuantity === "string" &&
    "baseUnit" in value &&
    typeof value.baseUnit === "string" &&
    "quantityOverride" in value &&
    isNullableString(value.quantityOverride) &&
    "unitOverride" in value &&
    isNullableString(value.unitOverride) &&
    "checked" in value &&
    typeof value.checked === "boolean" &&
    "dismissed" in value &&
    typeof value.dismissed === "boolean" &&
    "pantryItemId" in value &&
    isNullableString(value.pantryItemId)
  );
}

function isPersistedGroceryList(value: unknown): value is PersistedGroceryList {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "revision" in value &&
    typeof value.revision === "number" &&
    Number.isInteger(value.revision) &&
    value.revision >= 0 &&
    "shoppingCycle" in value && typeof value.shoppingCycle === "number" && Number.isInteger(value.shoppingCycle) && value.shoppingCycle >= 1 &&
    "importedWeeklyPlanId" in value &&
    isNullableString(value.importedWeeklyPlanId) &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string" &&
    "recipes" in value &&
    Array.isArray(value.recipes) &&
    value.recipes.every(isRecipeOccurrence) &&
    "items" in value &&
    Array.isArray(value.items) &&
    value.items.every(isPersistedGroceryItem)
  );
}

function isGroceryListsResponse(value: unknown): value is { lists: GroceryListSummary[] } {
  return typeof value === "object" && value !== null && "lists" in value &&
    Array.isArray(value.lists) && value.lists.every((list) =>
      typeof list === "object" && list !== null &&
      "id" in list && typeof list.id === "string" &&
      "name" in list && typeof list.name === "string" &&
      "updatedAt" in list && typeof list.updatedAt === "string" &&
      "itemCount" in list && typeof list.itemCount === "number",
    );
}

function isGroceryListResponse(
  value: unknown,
): value is { list: PersistedGroceryList | null } {
  return (
    typeof value === "object" &&
    value !== null &&
    "list" in value &&
    (value.list === null || isPersistedGroceryList(value.list))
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
    "updatedAt" in value &&
    typeof value.updatedAt === "string" &&
    "meals" in value &&
    Array.isArray(value.meals) &&
    value.meals.every(
      (meal) =>
        typeof meal === "object" &&
        meal !== null &&
        "id" in meal &&
        typeof meal.id === "string" &&
        "recipeId" in meal &&
        typeof meal.recipeId === "string" &&
        "dayOffset" in meal &&
        typeof meal.dayOffset === "number" &&
        Number.isInteger(meal.dayOffset) &&
        "position" in meal &&
        typeof meal.position === "number" &&
        Number.isInteger(meal.position) &&
        "plannedServings" in meal &&
        (meal.plannedServings === null ||
          (typeof meal.plannedServings === "number" && Number.isInteger(meal.plannedServings) && meal.plannedServings >= 1 && meal.plannedServings <= 10_000)),
    )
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

function lineStateFromPersisted(item: PersistedGroceryItem): LineState {
  return {
    baseQuantity: item.baseQuantity,
    baseUnit: item.baseUnit,
    quantity: item.quantityOverride ?? item.baseQuantity,
    unit: item.unitOverride ?? item.baseUnit,
    checked: item.checked,
    dismissed: item.dismissed,
  };
}

function defaultLineState(line: GroceryLineCalculation): LineState {
  return {
    baseQuantity: line.quantity,
    baseUnit: line.unit,
    quantity: line.quantity,
    unit: line.unit,
    checked: false,
    dismissed: false,
  };
}

function manualLinesFromItems(items: PersistedGroceryItem[]): GroceryLineCalculation[] {
  return items.map((item) => ({
    id: item.lineKey,
    name: item.name,
    quantity: item.baseQuantity,
    unit: item.baseUnit,
    recipeIds: [],
    calculation: "manual",
  }));
}

function snapshotManualItems(items: PersistedGroceryItem[], states: Record<string, LineState>) {
  return items.map((item) => {
    const state = states[item.lineKey] ?? lineStateFromPersisted(item);
    return {
      ...item,
      quantityOverride: state.quantity === item.baseQuantity ? null : state.quantity,
      unitOverride: state.unit === item.baseUnit ? null : state.unit,
      checked: state.checked,
      dismissed: state.dismissed,
    };
  });
}

function reconcileLineStates(
  lines: GroceryLineCalculation[],
  current: Record<string, LineState>,
) {
  return Object.fromEntries(
    lines.map((line) => {
      const previous = current[line.id];

      if (!previous) {
        return [line.id, defaultLineState(line)];
      }

      const sameBase =
        previous.baseQuantity === line.quantity &&
        previous.baseUnit === line.unit;

      return [
        line.id,
        {
          baseQuantity: line.quantity,
          baseUnit: line.unit,
          quantity:
            previous.quantity !== previous.baseQuantity
              ? previous.quantity
              : line.quantity,
          unit: previous.unit !== previous.baseUnit ? previous.unit : line.unit,
          checked: sameBase ? previous.checked : false,
          dismissed: sameBase ? previous.dismissed : false,
        },
      ];
    }),
  );
}

export function remapSavedLineStates(
  lines: GroceryLineCalculation[],
  savedItems: PersistedGroceryItem[],
  savedStates: Record<string, LineState>,
) {
  const liveKeys = new Set(lines.map((line) => line.id));
  const signature = (name: string, unit: string) =>
    JSON.stringify([
      normalizeGroceryIngredientName(name, unit).normalizedName,
      unit.trim().replace(/\s+/gu, " ").toLocaleLowerCase(),
    ]);
  const oldBySignature = new Map<string, PersistedGroceryItem[]>();
  const newBySignature = new Map<string, GroceryLineCalculation[]>();

  for (const item of savedItems) {
    if (liveKeys.has(item.lineKey) || item.lineKey.startsWith("custom:")) {
      continue;
    }
    const key = signature(item.name, item.baseUnit);
    oldBySignature.set(key, [...(oldBySignature.get(key) ?? []), item]);
  }
  for (const line of lines) {
    if (savedStates[line.id] || line.calculation === "manual") {
      continue;
    }
    const key = signature(line.name, line.unit);
    newBySignature.set(key, [...(newBySignature.get(key) ?? []), line]);
  }

  const remapped = { ...savedStates };
  for (const [key, newLines] of newBySignature) {
    const oldItems = oldBySignature.get(key) ?? [];
    if (newLines.length === 1 && oldItems.length === 1) {
      remapped[newLines[0].id] = lineStateFromPersisted(oldItems[0]);
    }
  }
  return remapped;
}

/** Repeated manual occurrences are separate recipe batches, so all of them are kept. */
export function availableRecipeOccurrences(
  occurrences: RecipeOccurrence[],
  recipes: Array<{ id: string }>,
) {
  const recipeIds = new Set(recipes.map((recipe) => recipe.id));
  return occurrences.filter((occurrence) => recipeIds.has(occurrence.recipeId));
}

function countRecipeOccurrences(occurrences: RecipeOccurrence[]) {
  const counts = new Map<string, number>();

  for (const occurrence of occurrences) {
    counts.set(occurrence.recipeId, (counts.get(occurrence.recipeId) ?? 0) + 1);
  }

  return counts;
}

function calculateLinesForDraft(
  occurrences: RecipeOccurrence[],
  selectedPantryItems: PantryPickerOption[],
  recipes: RecipePickerOption[],
  pantryItems: PantryPickerOption[],
) {
  const counts = countRecipeOccurrences(occurrences);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const effectiveRecipes = [...counts.keys()]
    .map((id) => recipeById.get(id))
    .filter((recipe): recipe is RecipePickerOption => Boolean(recipe));

  return calculateGroceryLines(
    effectiveRecipes,
    pantryItems,
    new Set(selectedPantryItems.map((item) => item.id)),
    groceryRecipeMultipliers(occurrences, recipes),
  );
}

function createSnapshot(
  occurrences: RecipeOccurrence[],
  importedWeeklyPlanId: string | null,
  lines: GroceryLineCalculation[],
  states: Record<string, LineState>,
  manualItems: PersistedGroceryItem[],
): GroceryListSnapshot {
  return {
    importedWeeklyPlanId,
    recipes: occurrences,
    items: [...lines.map((line) => {
      const state = states[line.id] ?? defaultLineState(line);

      return {
        lineKey: line.id,
        name: line.name,
        baseQuantity: line.quantity,
        baseUnit: line.unit,
        quantityOverride:
          state.quantity === line.quantity ? null : state.quantity,
        unitOverride: state.unit === line.unit ? null : state.unit,
        checked: state.checked,
        dismissed: state.dismissed,
        pantryItemId: line.pantryItemId ?? null,
      };
    }), ...manualItems],
  };
}

function isStrictMonday(value: string) {
  const date = parseLocalDate(value);
  return date !== null && date.getDay() === 1;
}

function sourceDescription(
  line: GroceryLineCalculation,
  recipeNames: Map<string, string>,
  recipeCounts: Map<string, number>,
  pantryNames: Map<string, string>,
) {
  if (line.id.startsWith("custom:")) {
    return "Added manually";
  }
  const recipes = line.recipeIds
    .map((id) => {
      const name = recipeNames.get(id);
      const count = recipeCounts.get(id) ?? 0;
      return name ? `${name}${count > 1 ? ` ×${count}` : ""}` : null;
    })
    .filter((name): name is string => Boolean(name));
  const pantryName = line.pantryItemId
    ? pantryNames.get(line.pantryItemId)
    : null;
  const sources = [
    recipes.length ? `Recipes: ${recipes.join(", ")}` : null,
    pantryName ? `Pantry: ${pantryName}` : null,
  ].filter(Boolean);

  return sources.join(" · ");
}

export default function GroceryList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedImportWeek = searchParams.get("importWeek");
  const requestedListId = searchParams.get("listId");
  const cachedLists = peekClientCache("/api/grocery-lists", isGroceryListsResponse)?.lists;
  const cachedSelectedId = cachedLists?.find((list) => list.id === requestedListId)?.id ?? cachedLists?.[0]?.id ?? null;
  const cachedDetail = cachedSelectedId ? peekClientCache(`/api/grocery-lists/${cachedSelectedId}`, isGroceryListResponse)?.list ?? null : null;
  const [allRecipes, setAllRecipes] = useState<RecipePickerOption[]>([]);
  const [recipeLoadState, setRecipeLoadState] =
    useState<RecipePickerLoadState["status"]>("loading");
  const [pantryItems, setPantryItems] = useState<PantryPickerOption[]>([]);
  const [pantryLoadState, setPantryLoadState] =
    useState<PantryPickerLoadState["status"]>("loading");
  const [listLoadState, setListLoadState] = useState<LoadState>(() => cachedLists && (!cachedSelectedId || cachedDetail) ? "ready" : "loading");
  const [lists, setLists] = useState<GroceryListSummary[]>(() => cachedLists ?? []);
  const [selectedListId, setSelectedListId] = useState<string | null>(() => cachedSelectedId);
  const [listName, setListName] = useState("");
  const [listActionError, setListActionError] = useState<string | null>(null);
  const [listActionBusy, setListActionBusy] = useState(false);
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [isRenamingList, setIsRenamingList] = useState(false);
  const [manualItems, setManualItems] = useState<PersistedGroceryItem[]>([]);
  const [manualName, setManualName] = useState("");
  const [manualQuantity, setManualQuantity] = useState("");
  const [manualUnit, setManualUnit] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [loadedList, setLoadedList] = useState<PersistedGroceryList | null>(() => cachedDetail);
  const [refreshingDetail, setRefreshingDetail] = useState(false);
  const [listRequestNumber, setListRequestNumber] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [recipeOccurrences, setRecipeOccurrences] = useState<
    RecipeOccurrence[]
  >([]);
  const [selectedPantryItems, setSelectedPantryItems] = useState<
    PantryPickerOption[]
  >([]);
  const [importedWeeklyPlanId, setImportedWeeklyPlanId] = useState<
    string | null
  >(null);
  const [lineStates, setLineStates] = useState<Record<string, LineState>>({});
  const cleanDraftRef = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [purchasePending, setPurchasePending] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferMessage, setTransferMessage] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importAttempt, setImportAttempt] = useState(0);
  const [importConfirmation, setImportConfirmation] = useState<string | null>(
    null,
  );
  const attemptedImportRef = useRef<string | null>(null);
  const attemptedListCreationRef = useRef<string | null>(null);
  const lastRequestedListIdRef = useRef(requestedListId);
  const addItemDialogRef = useRef<HTMLDialogElement>(null);
  const addItemTriggerRef = useRef<HTMLButtonElement>(null);
  const manualNameRef = useRef<HTMLInputElement>(null);
  const allRecipesRef = useRef(allRecipes);
  const pantryItemsRef = useRef(pantryItems);
  const recipeOccurrencesRef = useRef(recipeOccurrences);
  const selectedPantryItemsRef = useRef(selectedPantryItems);
  const lineStatesRef = useRef(lineStates);
  const importedWeeklyPlanIdRef = useRef(importedWeeklyPlanId);
  const dirtyRef = useRef(false);
  const manualItemsRef = useRef(manualItems);
  const revisionRef = useRef<number | null>(cachedDetail?.revision ?? null);
  const hydratedRevisionRef = useRef<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const requestedListChanged = requestedListId !== lastRequestedListIdRef.current;
    lastRequestedListIdRef.current = requestedListId;
    clientFetch("/api/grocery-lists", { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok || !isGroceryListsResponse(payload)) {
          throw new Error("Unable to load grocery lists");
        }
        setLists(payload.lists);
        const requestedList = payload.lists.find((list) => list.id === requestedListId);
        setSelectedListId((current) => requestedListChanged && requestedList
          ? requestedList.id
          : current && payload.lists.some((list) => list.id === current)
            ? current : requestedList?.id ?? payload.lists[0]?.id ?? null);
        if (payload.lists.length === 0) {
          setListLoadState("ready");
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {return;}
        setListLoadState("error");
      });
    return () => controller.abort();
  }, [listRequestNumber, requestedListId]);

  useEffect(() => {
    if (!selectedListId) {return;}
    const controller = new AbortController();

    clientFetch(`/api/grocery-lists/${selectedListId}`, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok || !isGroceryListResponse(payload)) {
          throw new Error("Unable to load grocery list");
        }

        const nextRevision = payload.list?.revision ?? null;
        if (controller.signal.aborted || isOlderGroceryRevision(nextRevision, revisionRef.current)) {
          return;
        }
        if (hydratedRevisionRef.current !== null && nextRevision !== hydratedRevisionRef.current) {
          if (dirtyRef.current) {
            setSaveError("This grocery list changed elsewhere. Reload it before saving your changes.");
            setListLoadState("ready");
            return;
          }
          setRefreshingDetail(true);
        }
        revisionRef.current = nextRevision;
        setLoadedList(payload.list);
        setListLoadState("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setListLoadState("error");
      });

    return () => controller.abort();
  }, [selectedListId, listRequestNumber]);

  useEffect(() => {
    if (!requestedImportWeek || !isStrictMonday(requestedImportWeek) ||
      selectedListId || lists.length || listLoadState !== "ready" ||
      attemptedListCreationRef.current === requestedImportWeek) {
      return;
    }

    attemptedListCreationRef.current = requestedImportWeek;
    setListActionBusy(true);
    clientFetch("/api/grocery-lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: `Week of ${requestedImportWeek}` }),
    }).then(async (response) => {
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isGroceryListResponse(payload) || !payload.list) {
        throw new Error("Unable to create a list for this week");
      }
      const list = payload.list;
      setLists([{ id: list.id, name: list.name, updatedAt: list.updatedAt, itemCount: 0 }]);
      setListLoadState("loading");
      setSelectedListId(list.id);
    }).catch(() => {
      setListActionError("Could not create a list for this weekly plan. Please try creating one above.");
    }).finally(() => setListActionBusy(false));
  }, [listLoadState, lists.length, requestedImportWeek, selectedListId]);

  const handleRecipeLoadStateChange = useCallback(
    (state: RecipePickerLoadState) => {
      setRecipeLoadState(state.status);
      if (state.status === "ready") {
        setAllRecipes(state.recipes);
      }
    },
    [],
  );

  const handlePantryLoadStateChange = useCallback(
    (state: PantryPickerLoadState) => {
      setPantryLoadState(state.status);
      if (state.status === "ready") {
        setPantryItems(state.items);
      }
    },
    [],
  );

  useEffect(() => {
    if (
      (initialized && hydratedRevisionRef.current === (loadedList?.revision ?? null)) ||
      listLoadState !== "ready" ||
      recipeLoadState !== "ready" ||
      pantryLoadState !== "ready"
    ) {
      return;
    }

    const availableOccurrences = availableRecipeOccurrences(loadedList?.recipes ?? [], allRecipes);
    const selectedPantryIds = new Set(
      (loadedList?.items ?? []).flatMap((item) =>
        item.pantryItemId ? [item.pantryItemId] : [],
      ),
    );

    const timeout = window.setTimeout(() => {
      const availablePantryItems = pantryItems.filter((item) =>
        selectedPantryIds.has(item.id),
      );
      const persistedStates = Object.fromEntries(
        (loadedList?.items ?? []).map((item) => [
          item.lineKey,
          lineStateFromPersisted(item),
        ]),
      );
      const initialLines = calculateLinesForDraft(
        availableOccurrences,
        availablePantryItems,
        allRecipes,
        pantryItems,
      );
      const persistedManualItems = (loadedList?.items ?? []).filter((item) => item.lineKey.startsWith("custom:"));
      const initialStates = reconcileLineStates(
        [...initialLines, ...manualLinesFromItems(persistedManualItems)],
        remapSavedLineStates(initialLines, loadedList?.items ?? [], persistedStates),
      );
      const openingLines = [...initialLines, ...manualLinesFromItems(persistedManualItems)];
      cleanDraftRef.current = groceryDraftFingerprint(
        availableOccurrences,
        availablePantryItems.map((item) => item.id),
        openingLines,
        initialStates,
      );

      setRecipeOccurrences(availableOccurrences);
      setManualItems(persistedManualItems);
      setSelectedPantryItems(availablePantryItems);
      setImportedWeeklyPlanId(loadedList?.importedWeeklyPlanId ?? null);
      setLineStates(initialStates);
      hydratedRevisionRef.current = loadedList?.revision ?? null;
      setInitialized(true);
      setRefreshingDetail(false);
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [
    allRecipes,
    initialized,
    listLoadState,
    loadedList,
    pantryItems,
    pantryLoadState,
    recipeLoadState,
  ]);

  const recipeCounts = useMemo(
    () => countRecipeOccurrences(recipeOccurrences),
    [recipeOccurrences],
  );
  const recipeMultipliers = useMemo(
    () => groceryRecipeMultipliers(recipeOccurrences, allRecipes),
    [recipeOccurrences, allRecipes],
  );
  const recipeById = useMemo(
    () => new Map(allRecipes.map((recipe) => [recipe.id, recipe])),
    [allRecipes],
  );
  const effectiveRecipes = useMemo(
    () =>
      [...recipeCounts.keys()]
        .map((id) => recipeById.get(id))
        .filter((recipe): recipe is RecipePickerOption => Boolean(recipe)),
    [recipeById, recipeCounts],
  );
  const manualRecipes = useMemo(() => recipeOccurrences
    .filter((occurrence) => occurrence.source === "MANUAL")
    .flatMap((occurrence) => {
      const recipe = recipeById.get(occurrence.recipeId);
      return recipe ? [recipe] : [];
    }), [recipeById, recipeOccurrences]);
  const sourcesReady =
    initialized &&
    selectedListId !== null &&
    listLoadState === "ready" &&
    recipeLoadState === "ready" &&
    pantryLoadState === "ready" &&
    !refreshingDetail;
  // Picker retries keep the last loaded source data available for display.
  const canShowCalculatedLines = initialized && selectedListId !== null;
  const calculatedLines = useMemo(
    () =>
      canShowCalculatedLines
        ? calculateGroceryLines(
            effectiveRecipes,
            pantryItems,
            new Set(selectedPantryItems.map((item) => item.id)),
            recipeMultipliers,
          )
        : [],
    [
      effectiveRecipes,
      pantryItems,
      recipeMultipliers,
      selectedPantryItems,
      canShowCalculatedLines,
    ],
  );
  const allLines = useMemo(
    () => [...calculatedLines, ...manualLinesFromItems(manualItems)],
    [calculatedLines, manualItems],
  );

  const reconciledLineStates = useMemo(
    () => reconcileLineStates(allLines, lineStates),
    [allLines, lineStates],
  );
  const draftFingerprint = groceryDraftFingerprint(
    recipeOccurrences,
    selectedPantryItems.map((item) => item.id),
    allLines,
    reconciledLineStates,
  );
  const dirty = initialized && cleanDraftRef.current !== null &&
    draftFingerprint !== cleanDraftRef.current;

  useEffect(() => {
    allRecipesRef.current = allRecipes;
    pantryItemsRef.current = pantryItems;
    recipeOccurrencesRef.current = recipeOccurrences;
    selectedPantryItemsRef.current = selectedPantryItems;
    lineStatesRef.current = reconciledLineStates;
    manualItemsRef.current = manualItems;
    importedWeeklyPlanIdRef.current = importedWeeklyPlanId;
    dirtyRef.current = dirty;
  }, [
    allRecipes,
    dirty,
    importedWeeklyPlanId,
    pantryItems,
    recipeOccurrences,
    reconciledLineStates,
    manualItems,
    selectedPantryItems,
  ]);

  useUnsavedChangesWarning(dirty);

  useEffect(() => {
    if (!importConfirmation) {
      return;
    }
    const timeout = window.setTimeout(() => setImportConfirmation(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [importConfirmation]);

  useEffect(() => {
    if (!requestedImportWeek || !sourcesReady || !selectedListId || saving) {
      return;
    }

    const importWeek = requestedImportWeek;
    const attemptKey = `${importWeek}:${importAttempt}`;
    if (attemptedImportRef.current === attemptKey) {
      return;
    }
    attemptedImportRef.current = attemptKey;

    const controller = new AbortController();

    async function importPlan() {
      if (!isStrictMonday(importWeek)) {
        setImportError("The requested week must be a valid Monday date.");
        return;
      }

      setImporting(true);
      setImportError(null);

      try {
        const planResponse = await clientFetch(`/api/weekly-plans/${importWeek}`, {
          signal: controller.signal,
        });
        const planPayload: unknown = await planResponse
          .json()
          .catch(() => null);

        if (!planResponse.ok || !isWeeklyPlanResponse(planPayload)) {
          throw new Error("Unable to load the weekly plan.");
        }
        if (!planPayload.plan) {
          throw new Error("No weekly plan exists for that week.");
        }

        const hasImportedWeek = importedWeeklyPlanIdRef.current !== null;
        if (hasImportedWeek || dirtyRef.current) {
          const previousMealCount = recipeOccurrencesRef.current.filter(
            (occurrence) => occurrence.source === "WEEKLY_PLAN",
          ).length;
          const nextMealCount = planPayload.plan.meals.length;
          const planChange = hasImportedWeek
            ? `Replace the currently imported week's ${previousMealCount} ${previousMealCount === 1 ? "meal" : "meals"} with ${nextMealCount} ${nextMealCount === 1 ? "meal" : "meals"} from the selected week?`
            : `Add ${nextMealCount} ${nextMealCount === 1 ? "meal" : "meals"} from the selected week?`;
          const unsavedChanges = dirtyRef.current
            ? " Your unsaved grocery list changes will be included in this save."
            : "";
          if (!window.confirm(`${planChange} Manual recipes will stay. The updated grocery list will be saved immediately.${unsavedChanges}`)) {
            router.replace("/grocery-list");
            return;
          }
        }

        const manualOccurrences = recipeOccurrencesRef.current.filter(
          (occurrence) => occurrence.source === "MANUAL",
        );
        const nextOccurrences: RecipeOccurrence[] = [
          ...manualOccurrences,
          ...planPayload.plan.meals.map((meal) => ({
            recipeId: meal.recipeId,
            source: "WEEKLY_PLAN" as const,
            plannedServings: meal.plannedServings,
          })),
        ];
        const nextCounts = countRecipeOccurrences(nextOccurrences);
        const recipesById = new Map(
          allRecipesRef.current.map((recipe) => [recipe.id, recipe]),
        );
        const nextRecipes = [...nextCounts.keys()]
          .map((id) => recipesById.get(id))
          .filter((recipe): recipe is RecipePickerOption => Boolean(recipe));
        const nextLines = calculateGroceryLines(
          nextRecipes,
          pantryItemsRef.current,
          new Set(selectedPantryItemsRef.current.map((item) => item.id)),
          groceryRecipeMultipliers(nextOccurrences, allRecipesRef.current),
        );
        const limitError = groceryLimitError(
          nextOccurrences.length,
          nextLines.length + manualItemsRef.current.length,
        );
        if (limitError) {
          throw new Error(limitError);
        }
        const nextLineStates = reconcileLineStates(
          [...nextLines, ...manualLinesFromItems(manualItemsRef.current)],
          lineStatesRef.current,
        );

        setRecipeOccurrences(nextOccurrences);
        setImportedWeeklyPlanId(planPayload.plan.id);
        setLineStates(nextLineStates);

        const saveResponse = await clientFetch(`/api/grocery-lists/${selectedListId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...createSnapshot(
              nextOccurrences,
              planPayload.plan.id,
              nextLines,
              nextLineStates,
              snapshotManualItems(manualItemsRef.current, nextLineStates),
            ),
            expectedRevision: revisionRef.current,
          }),
          signal: controller.signal,
        });
        const savePayload: unknown = await saveResponse
          .json()
          .catch(() => null);

        if (saveResponse.status === 409) {
          throw new Error("This grocery list changed elsewhere. Reload it before importing the plan.");
        }

        if (
          !saveResponse.ok ||
          !isGroceryListResponse(savePayload) ||
          !savePayload.list
        ) {
          throw new Error("Unable to save the imported grocery list.");
        }

        revisionRef.current = savePayload.list.revision;
        hydratedRevisionRef.current = savePayload.list.revision;
        setLoadedList(savePayload.list);
        cleanDraftRef.current = groceryDraftFingerprint(
          nextOccurrences,
          selectedPantryItemsRef.current.map((item) => item.id),
          [...nextLines, ...manualLinesFromItems(manualItemsRef.current)],
          nextLineStates,
        );
        setLists((current) => current.map((list) => list.id === selectedListId ? {
          ...list,
          itemCount: savePayload.list!.items.length,
          updatedAt: savePayload.list!.updatedAt,
        } : list));
        setSaveError(null);
        setImportConfirmation("Weekly plan added to your grocery list.");
        router.replace("/grocery-list");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setImportError(
          error instanceof Error
            ? error.message
            : "Unable to import the weekly plan.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setImporting(false);
        }
      }
    }

    void importPlan();
    return () => controller.abort();
  }, [
    importAttempt,
    requestedImportWeek,
    selectedListId,
    router,
    saving,
    sourcesReady,
  ]);

  const visibleLines = useMemo(
    () =>
      allLines.filter(
        (line) => !(reconciledLineStates[line.id]?.dismissed ?? false),
      ),
    [allLines, reconciledLineStates],
  );
  const shoppingLines = useMemo(() => [...visibleLines].sort((left, right) =>
    Number((reconciledLineStates[left.id] ?? defaultLineState(left)).checked) -
    Number((reconciledLineStates[right.id] ?? defaultLineState(right)).checked) ||
    Number(Boolean(right.pantryCheck)) - Number(Boolean(left.pantryCheck))),
  [visibleLines, reconciledLineStates]);
  const dismissedLines = useMemo(
    () =>
      allLines.filter(
        (line) => reconciledLineStates[line.id]?.dismissed ?? false,
      ),
    [allLines, reconciledLineStates],
  );
  const selectedRecipeIds = useMemo(
    () => new Set(recipeCounts.keys()),
    [recipeCounts],
  );
  const matchingRecommendations = useMemo(
    () =>
      sourcesReady
        ? calculateRecipeRecommendations(
            allRecipes,
            pantryItems,
            visibleLines,
            new Set(),
          )
        : [],
    [allRecipes, pantryItems, sourcesReady, visibleLines],
  );
  const recommendations = useMemo(
    () =>
      matchingRecommendations.filter(
        (recommendation) => !selectedRecipeIds.has(recommendation.recipe.id),
      ),
    [matchingRecommendations, selectedRecipeIds],
  );
  const recipeNames = useMemo(
    () => new Map(allRecipes.map((recipe) => [recipe.id, recipe.name])),
    [allRecipes],
  );
  const pantryNames = useMemo(
    () => new Map(selectedPantryItems.map((item) => [item.id, item.name])),
    [selectedPantryItems],
  );
  const pantryAmountsByName = useMemo(() => {
    const grouped = new Map<string, Array<{ quantity: string | null; unit: string | null }>>();
    for (const item of pantryItems) {
      const name = item.normalizedName ?? normalizeGroceryIngredientName(item.name, item.unit).normalizedName;
      const amounts = grouped.get(name) ?? [];
      const matchingIndex = amounts.findIndex((amount) => amount.quantity && item.quantity &&
        combineCompatibleIngredientQuantities(amount.quantity, amount.unit, item.quantity, item.unit ?? "") !== null);
      if (matchingIndex >= 0 && item.quantity) {
        const existing = amounts[matchingIndex];
        amounts[matchingIndex] = {
          quantity: combineCompatibleIngredientQuantities(existing.quantity, existing.unit, item.quantity, item.unit ?? ""),
          unit: existing.unit,
        };
      } else {
        amounts.push({ quantity: item.quantity, unit: item.unit });
      }
      grouped.set(name, amounts);
    }
    return new Map([...grouped].map(([name, amounts]) => [name, amounts.map((amount) =>
      amount.quantity ? [amount.quantity, amount.unit].filter(Boolean).join(" ") : "quantity not set")]));
  }, [pantryItems]);
  const mutating = saving || importing || refreshingDetail || purchasePending !== null || transferBusy;

  const transferCandidates = visibleLines.flatMap((line) => {
    const persisted = loadedList?.items.find((item) => item.lineKey === line.id);
    const state = reconciledLineStates[line.id] ?? defaultLineState(line);
    return persisted?.purchaseInstanceId && persisted.checked && !persisted.dismissed &&
      !persisted.transferred && state.checked && !state.dismissed
      ? [{ lineKey: line.id, purchaseInstanceId: persisted.purchaseInstanceId,
          name: line.name, quantity: state.quantity, unit: state.unit }]
      : [];
  });

  async function submitTransfer(items: ReviewedTransferItem[]) {
    if (!selectedListId || !loadedList || dirty || mutating) {return;}
    setTransferBusy(true);
    setTransferError(null);
    try {
      const response = await clientFetch(`/api/grocery-lists/${selectedListId}/transfer-to-pantry`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: revisionRef.current, shoppingCycle: loadedList.shoppingCycle, items }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (response.status === 409) {throw new Error("This shopping trip changed. Reload the list before transferring items.");}
      if (!response.ok || !isGroceryListResponse(payload) || !payload.list) {
        throw new Error("Could not add these items to pantry. Review the amounts and try again.");
      }
      revisionRef.current = payload.list.revision;
      hydratedRevisionRef.current = payload.list.revision;
      setLoadedList(payload.list);
      setTransferOpen(false);
      setTransferMessage(`${items.length} item${items.length === 1 ? "" : "s"} added to pantry.`);
      invalidateClientCache(["/api/pantry-items", "/api/grocery-lists"]);
      try {
        const pantryResponse = await clientFetch("/api/pantry-items", { cache: "no-store" });
        const pantryPayload: unknown = await pantryResponse.json().catch(() => null);
        if (pantryResponse.ok && isPantryItemsResponse(pantryPayload)) {
          setPantryItems(pantryPayload.items);
        }
      } catch {
        // The transfer succeeded; pantry data will refresh on the next visit.
      }
    } catch (cause) {
      setTransferError(cause instanceof Error ? cause.message : "Could not add items to pantry.");
    } finally {setTransferBusy(false);}
  }

  async function startShoppingCycle() {
    if (!selectedListId || !loadedList || dirty || mutating ||
      !window.confirm("Reset this shopping trip? Purchased checkmarks will be cleared.")) {return;}
    setTransferBusy(true);
    setTransferError(null);
    try {
      const response = await clientFetch(`/api/grocery-lists/${selectedListId}/shopping-cycle`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: revisionRef.current }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (response.status === 409) {throw new Error("This list changed elsewhere. Reload before starting a new trip.");}
      if (!response.ok || !isGroceryListResponse(payload) || !payload.list) {throw new Error("Could not reset the shopping trip.");}
      revisionRef.current = payload.list.revision;
      hydratedRevisionRef.current = payload.list.revision;
      setLoadedList(payload.list);
      setLineStates((current) => Object.fromEntries(Object.entries(current).map(([key, state]) => [key, { ...state, checked: false }])));
      if (cleanDraftRef.current) {
        cleanDraftRef.current = payload.list.items.reduce((fingerprint, item) =>
          withSavedGroceryCheck(fingerprint, item.lineKey, false), cleanDraftRef.current);
      }
      setTransferMessage("Shopping trip reset. Purchase checkmarks are clear.");
    } catch (cause) {
      setTransferError(cause instanceof Error ? cause.message : "Could not reset the shopping trip.");
    } finally {setTransferBusy(false);}
  }

  function clearSaveError() {
    setSaveError(null);
  }

  function commitRecipes(recipes: RecipePickerOption[]) {
    const currentManualCounts = countRecipeOccurrences(recipeOccurrences.filter((occurrence) => occurrence.source === "MANUAL"));
    const nextManualCounts = countRecipeOccurrences(recipes.map((recipe) => ({ recipeId: recipe.id, source: "MANUAL" as const, plannedServings: null })));
    if (
      currentManualCounts.size === nextManualCounts.size &&
      [...nextManualCounts].every(([id, count]) => currentManualCounts.get(id) === count)
    ) {
      return;
    }

    const nextOccurrences: RecipeOccurrence[] = [
      ...recipeOccurrences.filter(
        (occurrence) => occurrence.source === "WEEKLY_PLAN",
      ),
      ...recipes.map((recipe) => ({
        recipeId: recipe.id,
        source: "MANUAL" as const,
        plannedServings: null,
      })),
    ];
    const nextLines = calculateLinesForDraft(
      nextOccurrences,
      selectedPantryItems,
      allRecipes,
      pantryItems,
    );
    const limitError = groceryLimitError(
      nextOccurrences.length,
      nextLines.length + manualItems.length,
    );
    if (limitError) {
      setSaveError(limitError);
      return;
    }
    setRecipeOccurrences(nextOccurrences);
    setLineStates(reconcileLineStates([...nextLines, ...manualLinesFromItems(manualItems)], reconciledLineStates));
    clearSaveError();
  }

  function changeSelectedRecipeCount(recipe: RecipePickerOption, amount: number) {
    if (mutating || !sourcesReady) {return;}
    if (amount > 0) {
      commitRecipes([...manualRecipes, recipe]);
      return;
    }
    const index = manualRecipes.findIndex((entry) => entry.id === recipe.id);
    if (index < 0) {return;}
    commitRecipes(manualRecipes.filter((_, entryIndex) => entryIndex !== index));
  }

  function commitPantryItems(items: PantryPickerOption[]) {
    const currentIds = new Set(selectedPantryItems.map((item) => item.id));
    const nextIds = new Set(items.map((item) => item.id));
    if (
      currentIds.size === nextIds.size &&
      [...nextIds].every((id) => currentIds.has(id))
    ) {
      return;
    }

    const nextLines = calculateLinesForDraft(
      recipeOccurrences,
      items,
      allRecipes,
      pantryItems,
    );
    const limitError = groceryLimitError(
      recipeOccurrences.length,
      nextLines.length + manualItems.length,
    );
    if (limitError) {
      setSaveError(limitError);
      return;
    }
    setSelectedPantryItems(items);
    setLineStates(reconcileLineStates([...nextLines, ...manualLinesFromItems(manualItems)], reconciledLineStates));
    clearSaveError();
  }

  function addRecommendedRecipe(id: string) {
    if (mutating || selectedRecipeIds.has(id)) {
      return;
    }
    const nextOccurrences: RecipeOccurrence[] = [
      ...recipeOccurrences,
      { recipeId: id, source: "MANUAL", plannedServings: null },
    ];
    const nextLines = calculateLinesForDraft(
      nextOccurrences,
      selectedPantryItems,
      allRecipes,
      pantryItems,
    );
    const limitError = groceryLimitError(
      nextOccurrences.length,
      nextLines.length + manualItems.length,
    );
    if (limitError) {
      setSaveError(limitError);
      return;
    }
    setRecipeOccurrences(nextOccurrences);
    setLineStates(reconcileLineStates([...nextLines, ...manualLinesFromItems(manualItems)], reconciledLineStates));
    clearSaveError();
  }

  function updateLine(
    line: GroceryLineCalculation,
    values: Pick<LineState, "quantity" | "unit">,
  ) {
    if (mutating) {
      return;
    }
    setLineStates((current) => ({
      ...current,
      [line.id]: {
        ...(reconciledLineStates[line.id] ?? defaultLineState(line)),
        ...values,
      },
    }));
    clearSaveError();
  }

  async function toggleLine(line: GroceryLineCalculation) {
    if (mutating || !sourcesReady || !selectedListId) {return;}
    const listId = selectedListId;
    const state = reconciledLineStates[line.id] ?? defaultLineState(line);
    const checked = !state.checked;
    const completesList = checked && visibleLines.length > 0 && visibleLines.every((item) =>
      item.id === line.id || (reconciledLineStates[item.id] ?? defaultLineState(item)).checked);
    const persisted = loadedList?.items.some((item) => item.lineKey === line.id) ?? false;
    let attemptedPatch = false;
    let purchaseConfirmed = false;
    setPurchasePending(line.id);
    setPurchaseError(null);
    clearSaveError();
    if (persisted) {
      setLineStates((current) => ({ ...current, [line.id]: { ...state, checked } }));
    }

    try {
      // Newly calculated/manual lines need an initial list save before a checked-only update.
      if (!persisted && !await saveList(true)) {
        throw new Error("Save the list before checking this new item.");
      }
      attemptedPatch = true;
      const saveCheck = (expectedRevision: number | null) =>
        clientFetch(`/api/grocery-lists/${listId}/items/${encodeURIComponent(line.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checked, expectedRevision }),
        });
      let response = await saveCheck(revisionRef.current);
      let latestList: PersistedGroceryList | null = null;
      if (response.status === 409 && !dirty) {
        // Someone else changed the list. With no local edits to lose, tick the latest version.
        const latestResponse = await clientFetch(`/api/grocery-lists/${listId}`, { cache: "no-store" });
        const latestPayload: unknown = await latestResponse.json().catch(() => null);
        latestList = latestResponse.ok && isGroceryListResponse(latestPayload) ? latestPayload.list : null;
        if (latestList?.items.some((item) => item.lineKey === line.id && !item.dismissed)) {
          response = await saveCheck(latestList.revision);
        }
      }
      const payload: unknown = await response.json().catch(() => null);
      if (response.status === 409 || response.status === 404) {
        throw new Error("This list changed elsewhere. Your edits are still here; reload before checking items.");
      }
      if (!response.ok || !isCheckedResponse(payload) || payload.lineKey !== line.id || payload.checked !== checked) {
        throw new Error("Could not save this purchase. Please try again.");
      }
      revisionRef.current = payload.revision;
      if (latestList) {
        // The hydrated revision stays behind so the page reloads its draft from this version.
        setRefreshingDetail(true);
        setLoadedList({
          ...latestList,
          revision: payload.revision,
          items: latestList.items.map((item) => item.lineKey === line.id ? { ...item, checked } : item),
        });
        return;
      }
      hydratedRevisionRef.current = payload.revision;
      setLoadedList((current) => current && current.id === listId ? {
        ...current,
        revision: payload.revision,
        items: current.items.map((item) => item.lineKey === line.id ? { ...item, checked } : item),
      } : current);
      if (cleanDraftRef.current) {
        cleanDraftRef.current = withSavedGroceryCheck(cleanDraftRef.current, line.id, checked);
      }
      setLineStates((current) => ({
        ...current,
        [line.id]: { ...(current[line.id] ?? state), checked },
      }));
      purchaseConfirmed = true;
    } catch (error) {
      if (attemptedPatch && !(error instanceof Error && error.message.includes("changed elsewhere"))) {
        // A lost PATCH response may still have succeeded. Verify before offering a retry.
        try {
          const response = await clientFetch(`/api/grocery-lists/${listId}`, { cache: "no-store" });
          const payload: unknown = await response.json().catch(() => null);
          const remote = isGroceryListResponse(payload) ? payload.list : null;
          const remoteItem = remote?.items.find((item) => item.lineKey === line.id);
          if (response.ok && remote && remoteItem?.checked === checked &&
            remote.revision === (revisionRef.current ?? -1) + 1) {
            revisionRef.current = remote.revision;
            hydratedRevisionRef.current = remote.revision;
            setLoadedList(remote);
            if (cleanDraftRef.current) {
              cleanDraftRef.current = withSavedGroceryCheck(cleanDraftRef.current, line.id, checked);
            }
            setLineStates((current) => ({ ...current, [line.id]: { ...(current[line.id] ?? state), checked } }));
            purchaseConfirmed = true;
            return;
          }
        } catch {
          // Keep the existing draft and tell the user that the purchase was not confirmed.
        }
      }
      setLineStates((current) => ({ ...current, [line.id]: { ...(current[line.id] ?? state), checked: state.checked } }));
      setPurchaseError(error instanceof Error ? error.message : "Could not confirm this purchase. Reload the list before checking it again.");
    } finally {
      setPurchasePending(null);
      if (purchaseConfirmed && completesList) {
        setTransferError(null);
        setTransferOpen(true);
      }
    }
  }

  function dismissLine(line: GroceryLineCalculation) {
    if (mutating) {
      return;
    }
    if (line.id.startsWith("custom:")) {
      setManualItems((current) => current.filter((item) => item.lineKey !== line.id));
      clearSaveError();
      return;
    }
    const removedIndex = visibleLines.findIndex(
      (candidate) => candidate.id === line.id,
    );
    setLineStates((current) => ({
      ...current,
      [line.id]: {
        ...(reconciledLineStates[line.id] ?? defaultLineState(line)),
        dismissed: true,
      },
    }));
    clearSaveError();
    requestAnimationFrame(() => {
      const removeButtons = document.querySelectorAll<HTMLButtonElement>(
        "[data-grocery-line-remove]",
      );
      const target =
        removeButtons[removedIndex] ??
        removeButtons[removedIndex - 1] ??
        document.querySelector<HTMLElement>("[data-grocery-items-heading]");
      target?.focus();
    });
  }

  function restoreLine(line: GroceryLineCalculation) {
    if (mutating) {
      return;
    }
    setLineStates((current) => ({
      ...current,
      [line.id]: {
        ...(reconciledLineStates[line.id] ?? defaultLineState(line)),
        dismissed: false,
      },
    }));
    clearSaveError();
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("[data-grocery-items-heading]")?.focus();
    });
  }

  function resetCalculatedAmount(line: GroceryLineCalculation) {
    if (mutating) {
      return;
    }
    setLineStates((current) => ({
      ...current,
      [line.id]: {
        ...(reconciledLineStates[line.id] ?? defaultLineState(line)),
        quantity: line.quantity,
        unit: line.unit,
      },
    }));
    clearSaveError();
  }

  async function saveList(forPendingPurchase = false): Promise<PersistedGroceryList | null> {
    if (!sourcesReady || saving || importing || refreshingDetail ||
      (purchasePending !== null && !forPendingPurchase) || !selectedListId) {
      return null;
    }
    const limitError = groceryLimitError(
      recipeOccurrences.length,
      allLines.length,
    );
    if (limitError) {
      setSaveError(limitError);
      return null;
    }
    setSaving(true);
    setSaveError(null);

    try {
      const reconciledStates = reconciledLineStates;
      const response = await clientFetch(`/api/grocery-lists/${selectedListId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createSnapshot(
            recipeOccurrences,
            importedWeeklyPlanId,
            calculatedLines,
            reconciledStates,
            snapshotManualItems(manualItems, reconciledStates),
          ),
          expectedRevision: revisionRef.current,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (response.status === 409) {
        setSaveError("This grocery list changed elsewhere. Reload it before saving.");
        return null;
      }

      if (!response.ok || !isGroceryListResponse(payload) || !payload.list) {
        throw new Error("Unable to save grocery list");
      }

      setLineStates(reconciledStates);
      revisionRef.current = payload.list.revision;
      hydratedRevisionRef.current = payload.list.revision;
      setLoadedList(payload.list);
      cleanDraftRef.current = draftFingerprint;
      setLists((current) => current.map((list) => list.id === selectedListId ? {
        ...list,
        itemCount: allLines.length,
        updatedAt: payload.list!.updatedAt,
      } : list));
      return payload.list;
    } catch {
      setSaveError("Unable to save grocery list. Your changes are still here.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  function retryListLoad() {
    setListLoadState("loading");
    setLoadedList(null);
    setInitialized(false);
    invalidateClientCache(["/api/grocery-lists"]);
    setListRequestNumber((current) => current + 1);
  }

  function resetDraft() {
    setRecipeOccurrences([]);
    setSelectedPantryItems([]);
    setManualItems([]);
    setImportedWeeklyPlanId(null);
    setLineStates({});
    setPurchaseError(null);
    setPurchasePending(null);
    cleanDraftRef.current = null;
    hydratedRevisionRef.current = null;
    revisionRef.current = null;
    setRefreshingDetail(false);
  }

  function switchList(id: string) {
    if (id === selectedListId || mutating || listActionBusy) {return;}
    if (dirty && !window.confirm("Discard unsaved changes and open another list?")) {return;}
    setInitialized(false);
    resetDraft();
    setLoadedList(null);
    setListLoadState("loading");
    setSelectedListId(id);
    setSaveError(null);
    setListActionError(null);
    router.replace(`/grocery-list?listId=${encodeURIComponent(id)}`);
  }

  async function createList(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = listName.trim();
    if (!name || name.length > 100 || listActionBusy || mutating) {return;}
    if (dirty && !window.confirm("Discard unsaved changes and create a new list?")) {return;}
    setListActionBusy(true);
    setListActionError(null);
    try {
      const response = await clientFetch("/api/grocery-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isGroceryListResponse(payload) || !payload.list) {
        throw new Error("Unable to create list");
      }
      const list = payload.list;
      setLists((current) => [...current, { id: list.id, name: list.name, updatedAt: list.updatedAt, itemCount: 0 }]);
      setListName("");
      setIsCreatingList(false);
      setInitialized(false);
      resetDraft();
      setLoadedList(null);
      setListLoadState("loading");
      setSelectedListId(list.id);
      router.replace(`/grocery-list?listId=${encodeURIComponent(list.id)}${requestedImportWeek ? `&importWeek=${encodeURIComponent(requestedImportWeek)}` : ""}`);
    } catch {
      setListActionError("Could not create the list. Please try again.");
    } finally {
      setListActionBusy(false);
    }
  }

  async function renameList(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = listName.trim();
    if (!selectedListId || !name || name.length > 100 || listActionBusy || mutating) {return;}
    setListActionBusy(true);
    setListActionError(null);
    try {
      const response = await clientFetch(`/api/grocery-lists/${selectedListId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, expectedRevision: revisionRef.current }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (response.status === 409) {
        setListActionError("This grocery list changed elsewhere. Reload it before renaming.");
        return;
      }
      if (!response.ok || !isGroceryListResponse(payload) || !payload.list) {throw new Error("Unable to rename list");}
      revisionRef.current = payload.list.revision;
      setLists((current) => current.map((list) => list.id === selectedListId ? { ...list, name } : list));
      setLoadedList((current) => current ? { ...current, name, revision: payload.list!.revision } : current);
      setIsRenamingList(false);
    } catch {
      setListActionError("Could not rename the list. Please try again.");
    } finally {
      setListActionBusy(false);
    }
  }

  async function deleteList() {
    if (!selectedListId || listActionBusy || mutating || !window.confirm(`Delete “${loadedList?.name ?? "this list"}” and all its items?`)) {return;}
    setListActionBusy(true);
    setListActionError(null);
    try {
      const response = await clientFetch(`/api/grocery-lists/${selectedListId}`, { method: "DELETE" });
      if (!response.ok) {throw new Error("Unable to delete list");}
      const remaining = lists.filter((list) => list.id !== selectedListId);
      setLists(remaining);
      setInitialized(false);
      resetDraft();
      setLoadedList(null);
      setListLoadState("ready");
      setSelectedListId(remaining[0]?.id ?? null);
      if (remaining.length) {setListLoadState("loading");}
      router.replace(remaining[0] ? `/grocery-list?listId=${encodeURIComponent(remaining[0].id)}` : "/grocery-list");
    } catch {
      setListActionError("Could not delete the list. Please try again.");
    } finally {
      setListActionBusy(false);
    }
  }

  function addManualItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = manualName.trim();
    if (!name || name.length > 200 || allLines.length >= MAX_GROCERY_ITEMS) {
      setManualError("Enter an item name (up to 200 characters).");
      return;
    }
    const item: PersistedGroceryItem = {
      lineKey: `custom:${crypto.randomUUID()}`,
      name: titleCaseIngredientName(name),
      baseQuantity: formatIngredientQuantity(manualQuantity.trim()) ?? "",
      baseUnit: manualUnit.trim(),
      quantityOverride: null,
      unitOverride: null,
      checked: false,
      dismissed: false,
      pantryItemId: null,
    };
    setManualItems((current) => [...current, item]);
    setManualName("");
    setManualQuantity("");
    setManualUnit("");
    setManualError(null);
    clearSaveError();
    closeAddItemDialog();
  }

  function openAddItemDialog() {
    addItemDialogRef.current?.showModal();
    requestAnimationFrame(() => manualNameRef.current?.focus());
  }

  function closeAddItemDialog() {
    addItemDialogRef.current?.close();
  }

  function retryImport() {
    attemptedImportRef.current = null;
    setImportError(null);
    setImportAttempt((current) => current + 1);
  }

  const noSources =
    recipeOccurrences.length === 0 && selectedPantryItems.length === 0;
  const purchasedCount = visibleLines.filter(
    (line) => (reconciledLineStates[line.id] ?? defaultLineState(line)).checked,
  ).length;
  const isListComplete = visibleLines.length > 0 && purchasedCount === visibleLines.length;

  async function exportToNotes() {
    const name = loadedList?.name ?? lists.find((entry) => entry.id === selectedListId)?.name ?? "Grocery list";
    const markdown = [`# ${name.replace(/\s+/g, " ").trim()}`, "", ...shoppingLines.map((line) => {
      const state = reconciledLineStates[line.id] ?? defaultLineState(line);
      const amount = [state.quantity, state.unit].filter(Boolean).join(" ");
      return `- [${state.checked ? "x" : " "}] ${[amount, line.name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim()}`;
    }), ""].join("\n");
    const file = new File([markdown], "Pantry Grocery List.md", { type: "text/plain" });
    setExportMessage(null);
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setExportMessage(/iPhone/i.test(navigator.userAgent)
          ? "Checklist downloaded. In Files, touch and hold the Markdown file, then choose Share → Notes."
          : /Macintosh/i.test(navigator.userAgent)
            ? "Checklist downloaded. In Notes, choose File → Import Markdown and select this file."
            : "Checklist downloaded. Import the Markdown file into Notes on an Apple device.");
      }
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {return;}
      setExportMessage("Could not export this checklist. Please try again.");
    }
  }
  const recommendationEmptyMessage =
    allRecipes.length === 0
      ? "Create a recipe to receive recommendations."
      : pantryItems.length === 0 && visibleLines.length === 0
        ? "Add pantry items or grocery items to receive recommendations."
        : matchingRecommendations.length > 0 && recommendations.length === 0
          ? "All matching recipes are already on your grocery list."
          : "No recipes match your pantry or current grocery list.";
  const isCreatingImportedList =
    requestedImportWeek !== null &&
    isStrictMonday(requestedImportWeek) &&
    selectedListId === null &&
    lists.length === 0 &&
    listLoadState === "ready" &&
    listActionError === null;
  const isPageLoading =
    listLoadState === "loading" ||
    isCreatingImportedList ||
    (selectedListId !== null &&
      !initialized &&
      (recipeLoadState === "loading" ||
        pantryLoadState === "loading" ||
        (listLoadState === "ready" &&
          recipeLoadState === "ready" &&
          pantryLoadState === "ready")));

  function openPantryTransfer() {
    setTransferError(null);
    setTransferOpen(true);
  }

  return (
    <>
    {isPageLoading ? (
      <p className="pantry-loading" role="status">
        Loading grocery list...
      </p>
    ) : null}
    <div className={isPageLoading ? "hidden" : "grid gap-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start"}>
      <aside aria-label="Your grocery lists" className="rounded-[1.5rem] border border-[#e2e4da] bg-white p-4 shadow-[0_12px_32px_rgba(36,52,43,0.04)] lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]">Your lists</h2>
          <button className="rounded-lg bg-[#e9f1e9] px-2.5 py-1.5 text-xs font-bold text-[#35644f] hover:bg-[#dbe9dc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50" data-first-use-target="grocery-list" disabled={listActionBusy || mutating} onClick={() => { setListName(""); setIsCreatingList(true); setIsRenamingList(false); }} type="button">+ New list</button>
        </div>
        {isCreatingList ? (
          <form className="mt-4 space-y-2" onSubmit={(event) => void createList(event)}>
            <label className="block text-xs font-bold text-[#4d5b50]" htmlFor="new-grocery-list-name">List name</label>
            <input autoFocus className="h-10 w-full rounded-lg border border-[#cbd5cb] px-3 text-sm outline-none focus:border-[#35644f]" id="new-grocery-list-name" maxLength={100} onChange={(event) => setListName(event.target.value)} placeholder="e.g. Weekend shop" required value={listName} />
            <div className="flex gap-2"><button className="pantry-button-primary" disabled={listActionBusy} type="submit">Create</button><button className="rounded-lg px-2 py-2 text-xs font-bold text-[#69766c]" onClick={() => setIsCreatingList(false)} type="button">Cancel</button></div>
          </form>
        ) : null}
        {listActionError ? <p className="mt-3 text-sm text-red-800" role="alert">{listActionError}</p> : null}
        {lists.length ? <ul className="mt-4 space-y-1.5">{lists.map((list) => (
          <li key={list.id}>
            <button aria-current={list.id === selectedListId ? "page" : undefined} className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-3 text-left text-sm transition-colors ${list.id === selectedListId ? "bg-[#e8f0e8] font-bold text-[#294e3e]" : "text-[#526258] hover:bg-[#f5f6f1]"}`} disabled={listActionBusy || mutating} onClick={() => switchList(list.id)} type="button"><span className="min-w-0 truncate">{list.name}</span><span className="shrink-0 text-xs text-[#7f8d81]">{list.id === selectedListId && canShowCalculatedLines ? allLines.length : list.itemCount}</span></button>
          </li>
        ))}</ul> : <p className="mt-5 text-sm leading-6 text-[#69766c]">Create a list for your next shop.</p>}
        {selectedListId ? (
          <section aria-labelledby="selected-recipes-title" className="mt-5 border-t border-[#e8e9e1] pt-5">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]" id="selected-recipes-title">
              Recipes added
            </h3>
            {effectiveRecipes.length ? (
              <ul className="mt-3 space-y-2">
                {effectiveRecipes.map((recipe) => {
                  const count = recipeCounts.get(recipe.id) ?? 1;
                  const manualCount = manualRecipes.filter((entry) => entry.id === recipe.id).length;
                  const plannedCount = count - manualCount;
                  return (
                    <li className="rounded-xl bg-[#f5f7f1] px-3 py-2.5" key={recipe.id}>
                      <Link className="block break-words rounded-sm text-sm font-semibold leading-5 text-[#294e3e] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" href={`/recipes/${recipe.id}?from=grocery-list&listId=${encodeURIComponent(selectedListId)}`}>
                        {recipe.name}
                      </Link>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#69766c]">Recipe batches</span>
                        <div className="flex items-center gap-1">
                          <button aria-label={`Remove one recipe batch of ${recipe.name}`} className="flex size-9 items-center justify-center rounded-lg border border-[#d8d3c8] text-lg font-bold text-[#35644f] hover:bg-white disabled:opacity-50" disabled={mutating || !sourcesReady || manualCount === 0} onClick={() => changeSelectedRecipeCount(recipe, -1)} type="button">−</button>
                          <span aria-label={`${manualCount} recipe batches`} className="min-w-6 text-center text-sm font-bold text-[#24342b]">{manualCount}</span>
                          <button aria-label={`Add another recipe batch of ${recipe.name}`} className="flex size-9 items-center justify-center rounded-lg border border-[#d8d3c8] text-lg font-bold text-[#35644f] hover:bg-white disabled:opacity-50" disabled={mutating || !sourcesReady || recipeOccurrences.length >= MAX_GROCERY_RECIPES} onClick={() => changeSelectedRecipeCount(recipe, 1)} type="button">+</button>
                        </div>
                      </div>
                      {plannedCount > 0 ? <p className="mt-1 text-xs text-[#69766c]">{plannedCount} planned {plannedCount === 1 ? "meal" : "meals"}{recipe.servings ? " scaled by planned servings when set" : "; each uses one full batch until a recipe yield is added"}.</p> : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm leading-5 text-[#7b887e]">
                No recipes added to this list yet.
              </p>
            )}
          </section>
        ) : null}
      </aside>
      <div className="min-w-0 space-y-7">
      {!selectedListId && listLoadState === "ready" ? <section className="rounded-[1.5rem] border border-dashed border-[#cbd5cb] bg-white p-8 text-center"><h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]">Your shopping starts with a list</h2><p className="mt-2 text-sm text-[#69766c]">Name a list for a trip, a meal plan, or the week ahead.</p><button className="pantry-button-primary mt-5" onClick={() => setIsCreatingList(true)} type="button">Create your first list</button></section> : null}
      {listLoadState === "error" ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">
            Unable to load your grocery list. Nothing has been changed.
          </p>
          <button
            className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
            onClick={retryListLoad}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : null}

      {saveError ? (
        <p className="text-sm font-semibold text-red-800" role="alert">
          {saveError}
        </p>
      ) : null}
      {purchaseError ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">{purchaseError}</p>
          <button className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800"
            onClick={() => {
              if (dirty && !window.confirm("Discard unsaved edits and reload this grocery list?")) {return;}
              setPurchaseError(null);
              retryListLoad();
            }} type="button">Reload list</button>
        </div>
      ) : null}
      {importing ? (
        <p className="text-sm font-semibold text-[#69736b]" role="status">
          Importing weekly plan...
        </p>
      ) : null}
      {importError ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">{importError}</p>
          {requestedImportWeek && isStrictMonday(requestedImportWeek) ? (
            <button
              className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 disabled:opacity-50"
              disabled={mutating}
              onClick={retryImport}
              type="button"
            >
              Try import again
            </button>
          ) : null}
        </div>
      ) : null}
      {importConfirmation ? (
        <p className="text-sm font-bold text-[#35644f]" role="status">
          {importConfirmation}
        </p>
      ) : null}

      {pantryLoadState === "error" ? (
        <p className="text-sm font-semibold text-red-800" role="alert">
          Unable to load pantry data. Open Add item, then try Add from pantry again.
        </p>
      ) : null}
      {recipeLoadState === "error" ? (
        <p className="text-sm font-semibold text-red-800" role="alert">
          Unable to load recipes. Open Add item, then try Add from recipes again.
        </p>
      ) : null}

      {selectedListId ? (
        <dialog
          aria-labelledby="grocery-sources-title"
          className="pantry-dialog"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeAddItemDialog();
            }
          }}
          onClose={() => addItemTriggerRef.current?.focus()}
          ref={addItemDialogRef}
        >
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="grocery-sources-title">Add item</h2>
                <p className="mt-1 text-sm text-[#6f7a71]">Type an item or choose from your pantry and recipes.</p>
              </div>
              <button aria-label="Close add item dialog" className="pantry-dialog-close" onClick={closeAddItemDialog} type="button">Close</button>
            </div>
          <form className="mt-5 rounded-2xl bg-[#f5f7f1] p-4" onSubmit={addManualItem}>
            <label className="text-sm font-bold text-[#344b3a]" htmlFor="manual-grocery-name">Add an item manually</label>
            <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_6rem_auto]">
              <input className="h-11 min-w-0 rounded-xl border border-[#d9e1d7] bg-white px-3 text-sm outline-none focus:border-[#35644f]" disabled={!sourcesReady || mutating} id="manual-grocery-name" maxLength={200} onChange={(event) => setManualName(event.target.value)} placeholder="Item name" ref={manualNameRef} required value={manualName} />
              <input aria-label="Quantity" className="h-11 min-w-0 rounded-xl border border-[#d9e1d7] bg-white px-3 text-sm outline-none focus:border-[#35644f]" disabled={!sourcesReady || mutating} maxLength={100} onChange={(event) => setManualQuantity(event.target.value)} placeholder="Qty" value={manualQuantity} />
              <input aria-label="Unit" className="h-11 min-w-0 rounded-xl border border-[#d9e1d7] bg-white px-3 text-sm outline-none focus:border-[#35644f]" disabled={!sourcesReady || mutating} maxLength={100} onChange={(event) => setManualUnit(event.target.value)} placeholder="Unit" value={manualUnit} />
              <button className="pantry-button-primary" disabled={!sourcesReady || mutating || allLines.length >= MAX_GROCERY_ITEMS} type="submit">Add item</button>
            </div>
            {manualError ? <p className="mt-2 text-sm text-red-800" role="alert">{manualError}</p> : null}
          </form>
          <div className="mt-5 border-t border-[#e8e9e1] pt-5">
            <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#7b887e]">Or add from</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
            <RecipePickerDialog
              disabled={!selectedListId || mutating || (!initialized && recipeLoadState !== "error")}
              maxSelections={MAX_GROCERY_RECIPES - recipeOccurrences.filter((occurrence) => occurrence.source === "WEEKLY_PLAN").length}
              onCommit={(recipes) => {
                commitRecipes(recipes);
                requestAnimationFrame(closeAddItemDialog);
              }}
              onLoadStateChange={handleRecipeLoadStateChange}
              pantryItems={pantryItems}
              pantryStatus={pantryLoadState}
              selectedRecipes={manualRecipes}
            />
            <PantryPickerDialog
              disabled={!selectedListId || mutating || (!initialized && pantryLoadState !== "error")}
              onCommit={(items) => {
                commitPantryItems(items);
                requestAnimationFrame(closeAddItemDialog);
              }}
              onLoadStateChange={handlePantryLoadStateChange}
              selectedItems={selectedPantryItems}
            />
            <RecipeRecommendationsDialog
              disabled={
                !sourcesReady ||
                mutating ||
                recipeOccurrences.length >= MAX_GROCERY_RECIPES
              }
              emptyMessage={recommendationEmptyMessage}
              onAddRecipe={addRecommendedRecipe}
              recommendations={recommendations}
            />
            {recipeOccurrences.length >= MAX_GROCERY_RECIPES ? (
              <span className="text-sm font-semibold text-[#6f7a71]" role="status">
                Maximum of 200 recipe selections reached.
              </span>
            ) : null}
            </div>
        </div>
          </div>
        </dialog>
      ) : null}

      {selectedListId ? (
        <section aria-labelledby="grocery-items-title" className="rounded-[1.5rem] border border-[#e2e4da] bg-white p-5 shadow-[0_12px_32px_rgba(36,52,43,0.04)] sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              {isRenamingList ? (
                <form className="flex flex-wrap gap-2" onSubmit={(event) => void renameList(event)}>
                  <input autoFocus aria-label="List name" className="h-10 min-w-0 rounded-lg border border-[#cbd5cb] px-3" maxLength={100} onChange={(event) => setListName(event.target.value)} required value={listName} />
                  <button className="pantry-button-primary" disabled={listActionBusy} type="submit">Save name</button>
                  <button className="rounded-lg px-2 text-sm text-[#69766c]" onClick={() => setIsRenamingList(false)} type="button">Cancel</button>
                </form>
              ) : (
                <p className="truncate [font-family:Georgia,serif] text-[2rem] font-bold leading-tight text-[#24342b] sm:text-[2rem]">
                  {loadedList?.name ?? lists.find((list) => list.id === selectedListId)?.name ?? "Grocery list"}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!isRenamingList ? <button aria-label="Rename list" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#35644f] hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50" disabled={listActionBusy || mutating || listLoadState !== "ready"} onClick={() => { setListName(loadedList?.name ?? ""); setIsRenamingList(true); setIsCreatingList(false); }} title="Rename list" type="button"><ActionIcon action="edit" className="h-5 w-5" /></button> : null}
              <button aria-label="Delete list" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#9b4f40] hover:bg-[#f8ebe5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:opacity-50" disabled={listActionBusy || mutating || listLoadState !== "ready"} onClick={() => void deleteList()} title="Delete list" type="button"><ActionIcon action="delete" className="h-5 w-5" /></button>
            </div>
          </div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h2
              className="[font-family:Georgia,serif] text-xl font-bold leading-tight text-[#24342b]"
              data-grocery-items-heading
              id="grocery-items-title"
              tabIndex={-1}
            >
              Items to buy
            </h2>
            {visibleLines.length ? (
              <div className="w-full rounded-xl bg-[#edf3ed] px-4 py-3 sm:w-52" role="status">
                <p className="text-sm font-bold text-[#35644f]">{purchasedCount} of {visibleLines.length} purchased</p>
                <progress aria-label="Shopping progress" className="pantry-progress mt-2" max={visibleLines.length} value={purchasedCount} />
              </div>
            ) : null}
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            {isListComplete && transferCandidates.length > 0 ? <button className="pantry-button-secondary" disabled={dirty || mutating} onClick={openPantryTransfer} type="button">Add to pantry</button> : null}
            {isListComplete ? <button className="pantry-button-secondary" disabled={dirty || mutating} onClick={() => void startShoppingCycle()} type="button">Reset</button> : null}
            <button
              className="pantry-button-secondary"
              disabled={listLoadState !== "ready" || !initialized || mutating || visibleLines.length === 0}
              onClick={() => void exportToNotes()}
              type="button"
            >
              Export List
            </button>
            <button
              aria-haspopup="dialog"
              className="pantry-button-primary"
              disabled={listLoadState !== "ready" || mutating}
              onClick={openAddItemDialog}
              ref={addItemTriggerRef}
              type="button"
            >
              + Add item
            </button>
            {initialized ? (
              <button
                className="pantry-button-primary"
                disabled={!dirty || !sourcesReady || mutating}
                onClick={() => void saveList()}
                type="button"
              >
                {saving ? "Saving..." : "Save list"}
              </button>
            ) : null}
            {dirty ? (
              <span className="text-sm font-semibold text-[#9b5f34]">
                Unsaved changes
              </span>
            ) : null}
          </div>
          {exportMessage ? <p className="mb-4 text-sm text-[#526354]" role="status">{exportMessage}</p> : null}
          {visibleLines.length ? (
            <p className="mb-4 text-sm text-[#6f7a71]">
              Quantity edits need Save list. Purchased items save automatically; checking a new item saves the list first.
            </p>
          ) : null}
          {purchasePending ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">Saving purchase…</p> : null}
          {transferMessage ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">{transferMessage}</p> : null}
          {transferError && !transferOpen ? <p className="mb-3 text-sm font-semibold text-red-800" role="alert">{transferError} <button className="underline" onClick={retryListLoad} type="button">Reload list</button></p> : null}
          {transferOpen ? <GroceryTransferDialog busy={transferBusy} error={transferError} items={transferCandidates} onClose={() => setTransferOpen(false)} onSubmit={submitTransfer} /> : null}
          {visibleLines.length ? (
            <ul className="divide-y divide-[#ebe7dd] border-y border-[#e5e1d8]">
              {shoppingLines.map((line, index) => {
                const state =
                  reconciledLineStates[line.id] ?? defaultLineState(line);
                const source = sourceDescription(
                  line,
                  recipeNames,
                  recipeCounts,
                  pantryNames,
                );
                const hasOverride =
                  state.quantity !== line.quantity || state.unit !== line.unit;
                const pantryAmounts = pantryAmountsByName.get(normalizeGroceryIngredientName(line.name, line.unit).normalizedName) ?? [];

                return (
                  <li
                    className="grid gap-4 py-5 sm:grid-cols-[auto_minmax(0,1fr)_minmax(7rem,0.42fr)_minmax(7rem,0.42fr)_auto] sm:items-center"
                    key={line.id}
                  >
                    <button
                      aria-label={`Mark ${line.name} as purchased`}
                      aria-pressed={state.checked}
                      className={`flex size-7 items-center justify-center rounded-full border text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50 ${
                        state.checked
                          ? "border-[#35644f] bg-[#35644f] text-white"
                          : "border-[#c9cfc7] bg-[#fbfaf6] text-transparent hover:border-[#35644f]"
                      }`}
                      disabled={mutating || !sourcesReady || Boolean(loadedList?.items.find((item) => item.lineKey === line.id)?.transferred)}
                      onClick={() => void toggleLine(line)}
                      type="button"
                    >
                      <span
                        aria-hidden="true"
                        className={`block h-3 w-1.5 rotate-45 border-b-2 border-r-2 ${
                          state.checked ? "border-white" : "border-transparent"
                        }`}
                      />
                    </button>
                    <div className="min-w-0 self-center">
                      <p
                        className={`text-base font-bold ${
                          state.checked
                            ? "text-[#9aa49c] line-through"
                            : "text-[#24342b]"
                        }`}
                      >
                        {line.name}
                      </p>
                      {line.pantryCheck && !state.checked ? (
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#9b5f34]">
                          You have {line.pantryCheck}. Is that enough?
                          <button
                            aria-label={`I have enough ${line.name}`}
                            className="rounded-md font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
                            disabled={mutating}
                            onClick={() => dismissLine(line)}
                            type="button"
                          >
                            I have enough
                          </button>
                        </p>
                      ) : pantryAmounts.length > 0 ? <p className="mt-1 truncate text-xs font-semibold text-[#35644f]" title={`In pantry: ${pantryAmounts.join(" · ")}`}>In pantry: {pantryAmounts.join(" · ")}</p> : null}
                      {line.coverage === "tentative" ? (
                        <p className="mt-1 text-xs font-bold text-[#9b5f34]">Package size needs confirmation</p>
                      ) : null}
                      {loadedList?.items.find((item) => item.lineKey === line.id)?.transferred ? <p className="mt-1 text-xs font-bold text-[#35644f]">Added to pantry this trip</p> : null}
                      {source ? (
                        <p className="mt-1 text-xs font-medium text-[#8b958c]">
                          {source}
                        </p>
                      ) : null}
                      {line.warning && !line.pantryCheck ? (
                        <p className="mt-1 text-xs font-semibold text-[#9b5f34]">
                          {line.warning}
                        </p>
                      ) : null}
                      {hasOverride ? (
                        <button
                          className="mt-2 rounded-md text-xs font-bold text-[#35644f] underline decoration-[#b9c7b8] underline-offset-4 transition-colors hover:text-[#2d5644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
                          disabled={mutating}
                          onClick={() => resetCalculatedAmount(line)}
                          type="button"
                        >
                          Use calculated amount
                        </button>
                      ) : null}
                    </div>
                    <div>
                      <label
                        className="text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]"
                        htmlFor={`grocery-quantity-${index}`}
                      >
                        Quantity
                      </label>
                      <input
                        className="mt-1 h-10 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-sm font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={mutating}
                        id={`grocery-quantity-${index}`}
                        maxLength={100}
                        onChange={(event) =>
                          updateLine(line, {
                            quantity: event.target.value,
                            unit: state.unit,
                          })
                        }
                        onBlur={(event) => updateLine(line, {
                          quantity: formatIngredientQuantity(event.target.value) ?? "",
                          unit: state.unit,
                        })}
                        type="text"
                        value={state.quantity}
                      />
                    </div>
                    <div>
                      <label
                        className="text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]"
                        htmlFor={`grocery-unit-${index}`}
                      >
                        Unit
                      </label>
                      <input
                        className="mt-1 h-10 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-sm font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={mutating}
                        id={`grocery-unit-${index}`}
                        maxLength={100}
                        onChange={(event) =>
                          updateLine(line, {
                            quantity: state.quantity,
                            unit: event.target.value,
                          })
                        }
                        type="text"
                        value={state.unit}
                      />
                    </div>
                    <button
                      aria-label={`Remove ${line.name} from grocery list`}
                      className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9b4f40] transition-colors hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:cursor-not-allowed disabled:opacity-50"
                      data-grocery-line-remove
                      disabled={mutating}
                      onClick={() => dismissLine(line)}
                      title="Remove item"
                      type="button"
                    >
                      <RemoveIcon className="h-5 w-5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="border-y border-dashed border-[#d8d3c8] py-8 text-center">
              <p className="text-sm font-semibold text-[#6f7a71]">
                {!initialized
                  ? "Your items will appear when your recipes and pantry are ready."
                  : noSources
                    ? "Use Add item above to type an item or choose from your pantry and recipes."
                    : "Your pantry covers the selected recipes, or all generated items have been removed."}
              </p>
            </div>
          )}
          {dismissedLines.length ? (
            <div className="mt-5 rounded-xl border border-[#e5e1d8] bg-white px-4 py-3">
              <h3 className="text-sm font-bold text-[#24342b]">Removed items</h3>
              <p className="mt-1 text-xs text-[#6f7a71]">
                Restore an item if you still need to buy it.
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {dismissedLines.map((line) => (
                  <li className="flex items-center gap-2 rounded-lg bg-[#f5f3ed] px-3 py-2 text-sm" key={line.id}>
                    <span>{line.name}</span>
                    <button
                      aria-label={`Restore ${line.name} to grocery list`}
                      className="font-bold text-[#35644f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
                      disabled={mutating}
                      onClick={() => restoreLine(line)}
                      type="button"
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
      </div>
    </div>
    </>
  );
}
