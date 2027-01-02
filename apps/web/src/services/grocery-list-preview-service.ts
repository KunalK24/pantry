import { isManualGroceryItem, isOutdatedGroceryItem, type GroceryItem, type GroceryPreview, type GroceryPreviewLine } from "@pantry/shared/grocery";
import type { RecipeImage } from "@pantry/shared/recipe";

import {
  calculateGroceryLines,
  calculateRecipeRecommendations,
  coveredQuantity,
  describePantryAmounts,
  indexPantry,
  ingredientName,
  isStapleName,
  normalizeUnit,
  type GroceryLineCalculation,
  type PantryItemForGroceryList,
  type RecipeForGroceryList,
} from "@/lib/grocery-list";
import { groceryRecipeMultipliers } from "@/lib/grocery-serving-multipliers";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { prisma } from "@/lib/prisma";
import { simpleMealRecipe } from "@/lib/simple-meal";
import { storeAmount } from "@/lib/store-amount";
import type { GroceryListPreviewInput } from "@/schemas/grocery-list-preview";
import { listPantryItems } from "@/services/pantry-item-service";
import { listRecipes } from "@/services/recipe-service";
import { getGroceryList, NamedGroceryListNotFoundError } from "@/services/named-grocery-list-service";
import { getStapleNames } from "@/services/staple-service";

type PreviewRecipe = RecipeForGroceryList & Partial<RecipeImage>;

export class GroceryListPreviewReferenceError extends Error {
  constructor() {
    super("Grocery list preview references an unknown record");
    this.name = "GroceryListPreviewReferenceError";
  }
}

export class GroceryListPreviewLimitError extends Error {
  constructor() {
    super("Grocery list preview exceeds the item limit");
    this.name = "GroceryListPreviewLimitError";
  }
}

const ingredientOf = (name: string, unit: string | null) => identifyIngredient(name, unit).normalizedName;

/** Saved edits for each line, including those on the separate rows it replaces from an older list. */
function savedStateForLines(lines: GroceryLineCalculation[], items: GroceryItem[]) {
  const savedById = new Map(items.map((item) => [item.lineKey, item]));
  const outdatedByIngredient = new Map<string, GroceryItem[]>();
  for (const item of items.filter(isOutdatedGroceryItem)) {
    const key = ingredientOf(item.name, item.baseUnit);
    outdatedByIngredient.set(key, [...(outdatedByIngredient.get(key) ?? []), item]);
  }

  for (const line of lines) {
    const outdated = savedById.has(line.id) ? [] : outdatedByIngredient.get(ingredientOf(line.name, line.unit)) ?? [];
    if (outdated.length === 1) {
      savedById.set(line.id, outdated[0]);
    } else if (outdated.length > 1) {
      // Several rows became one: it is only done, or removed, when all of them were.
      const active = outdated.filter((item) => !item.dismissed);
      savedById.set(line.id, {
        ...outdated[0],
        baseQuantity: line.quantity,
        baseUnit: line.unit,
        quantityOverride: null,
        unitOverride: null,
        checked: active.length > 0 && active.every((item) => item.checked),
        dismissed: active.length === 0,
      });
    }
  }
  return savedById;
}

type SimpleMealToBuy = { id: string; name: string; ingredients: string[] };

/** The simple meals of the week a list was filled from, as they are planned now. Null when that week is not theirs. */
export async function getImportedSimpleMeals(userId: string, weeklyPlanId: string | null): Promise<SimpleMealToBuy[] | null> {
  if (!weeklyPlanId) {
    return [];
  }
  const plan = await prisma.weeklyPlan.findFirst({
    where: { userId, id: weeklyPlanId },
    select: { simpleMeals: {
      where: { ingredients: { isEmpty: false } },
      orderBy: [{ dayOffset: "asc" }, { position: "asc" }],
      select: { id: true, name: true, ingredients: true },
    } },
  });
  return plan?.simpleMeals ?? null;
}

export function buildGroceryListPreview(
  list: { items: GroceryItem[] },
  allRecipes: PreviewRecipe[],
  pantryItems: PantryItemForGroceryList[],
  input: GroceryListPreviewInput,
  staples: ReadonlySet<string> = new Set(),
  /** Meals without a recipe in the week this list was filled from. */
  simpleMeals: SimpleMealToBuy[] = [],
): GroceryPreview {
  // Unsaved edits replace the saved ones, so the result is always the list to save next.
  const currentItems: GroceryItem[] = input.items ?? list.items;
  const recipesById = new Map(allRecipes.map((recipe) => [recipe.id, recipe]));
  const recipeIds = [...new Set(input.recipes.map(({ recipeId }) => recipeId))];
  const effectiveRecipes = recipeIds.flatMap((id) => recipesById.get(id) ?? []);
  if (effectiveRecipes.length !== recipeIds.length) {throw new GroceryListPreviewReferenceError();}
  const multipliers = groceryRecipeMultipliers(input.recipes, effectiveRecipes);

  // The same meal on several days is listed once, and its amounts are added up for each day.
  const mealDays = Map.groupBy(simpleMeals, (meal) => JSON.stringify([meal.name, meal.ingredients]));
  const mealsToBuy = [...mealDays.values()].map((days) => days[0]);
  for (const [meal, ...otherDays] of mealDays.values()) {
    multipliers.set(meal.id, { numerator: BigInt(1 + otherDays.length), denominator: BigInt(1) });
  }
  const plannedFood: RecipeForGroceryList[] = [...effectiveRecipes, ...mealsToBuy.map(simpleMealRecipe)];

  const selectedPantryItemIds = new Set(input.selectedPantryItemIds);
  const pantryIds = new Set(pantryItems.map((item) => item.id));
  if ([...selectedPantryItemIds].some((id) => !pantryIds.has(id))) {
    throw new GroceryListPreviewReferenceError();
  }

  const calculatedLines = calculateGroceryLines(
    plannedFood,
    pantryItems,
    selectedPantryItemIds,
    multipliers,
  );
  const neededLines = calculateGroceryLines(
    plannedFood,
    [],
    new Set<string>(),
    multipliers,
  );
  const remainingById = new Map(calculatedLines.map((line) => [line.id, line]));
  const pantryNames = new Set(pantryItems.map((item) => ingredientName(item).normalizedName));
  const tentativeNames = new Set(calculatedLines.filter((line) => line.coverage === "tentative")
    .map((line) => ingredientOf(line.name, line.unit)));
  const pantryCoverage = neededLines.filter((line) => pantryNames.has(ingredientOf(line.name, line.unit))).map((line) => {
    const remaining = remainingById.get(line.id);
    const name = ingredientOf(line.name, line.unit);
    const isComparable = line.calculation === "computed" && !tentativeNames.has(name) &&
      (!remaining || (remaining.calculation === "computed" && normalizeUnit(remaining.unit) === normalizeUnit(line.unit)));
    const covered = isComparable ? coveredQuantity(line.quantity, remaining?.quantity ?? "0") : null;
    const review = covered === null || covered === "0";
    const amount = (quantity: string) => [quantity, line.unit].filter(Boolean).join(" ");
    return {
      id: line.id,
      name: line.name,
      needed: amount(line.quantity) || "Unknown",
      covered: review ? "Review" : amount(covered),
      toBuy: remaining?.calculation === "computed" ? amount(remaining.quantity) :
        remaining ? "Review" : amount("0"),
      review,
    };
  });
  // A pantry item the person put on the list themselves is something to buy, not to check.
  const stapleLineIds = new Set(calculatedLines.filter((line) =>
    line.recipeIds.length > 0 && !line.pantryItemId && isStapleName(ingredientOf(line.name, line.unit), staples)).map((line) => line.id));
  const savedById = savedStateForLines(calculatedLines, currentItems);
  const calculatedItems = calculatedLines.map((line) => {
    const previous = savedById.get(line.id);
    const sameBase = previous?.baseQuantity === line.quantity && previous.baseUnit === line.unit;
    const amount = { lineKey: line.id, name: line.name, baseQuantity: line.quantity, baseUnit: line.unit };
    const store = storeAmount(amount);
    return {
      ...amount,
      ...(store ? { store } : {}),
      quantityOverride: previous?.quantityOverride !== null && previous?.quantityOverride !== previous?.baseQuantity
        ? previous?.quantityOverride ?? null : null,
      unitOverride: previous?.unitOverride !== null && previous?.unitOverride !== previous?.baseUnit
        ? previous?.unitOverride ?? null : null,
      checked: sameBase ? previous.checked : false,
      // "I have enough" only answers for the amount that was shown.
      dismissed: (previous?.dismissed ?? false) && (sameBase || !(line.pantryCheck || stapleLineIds.has(line.id))),
      pantryItemId: line.pantryItemId ?? null,
    };
  });
  const manualItems = currentItems.filter((item) => isManualGroceryItem(item));
  const items = [...calculatedItems, ...manualItems];
  if (items.length > 1000) {throw new GroceryListPreviewLimitError();}
  const manualLines: GroceryLineCalculation[] = manualItems.map((item) => ({
    id: item.lineKey,
    name: item.name,
    quantity: item.baseQuantity,
    unit: item.baseUnit,
    recipeIds: [],
    calculation: "manual",
  }));
  const lines = [...calculatedLines, ...manualLines];
  const dismissedIds = new Set(items.filter((item) => item.dismissed).map((item) => item.lineKey));
  const pantry = indexPantry(pantryItems, staples);
  const pantryAmounts = describePantryAmounts(pantry);
  const pantryItemNames = new Map(pantryItems.map((item) => [item.id, item.name]));
  const recommendations = calculateRecipeRecommendations(
    allRecipes,
    pantry,
    lines.filter((line) => !dismissedIds.has(line.id)),
    new Set(recipeIds),
  ).map((recommendation) => ({
    recipeId: recommendation.recipe.id,
    name: recommendation.recipe.name,
    imageUrl: recommendation.recipe.imageUrl ?? null,
    imageVersion: recommendation.recipe.imageVersion ?? null,
    pantryCoveredNames: recommendation.pantryCoveredNames,
    ...(recommendation.tentativePantryNames
      ? { tentativePantryNames: recommendation.tentativePantryNames } : {}),
    ...(recommendation.assumedNames ? { assumedNames: recommendation.assumedNames } : {}),
    groceryOverlapNames: recommendation.groceryOverlapNames,
    missingNames: recommendation.missingNames,
    total: recommendation.total,
  }));

  const amountsFor = (name: string, unit: string) =>
    pantryAmounts.get(ingredientOf(name, unit));
  // A saved list can hold items the preview no longer makes, such as ones the pantry now covers.
  // Clients still show those that weren't removed, so they get the pantry stock too.
  const lineIds = new Set(lines.map((line) => line.id));
  const itemPantryAmounts = Object.fromEntries(currentItems.flatMap((item) => {
    const amounts = item.dismissed || lineIds.has(item.lineKey) ? undefined : amountsFor(item.name, item.baseUnit);
    return amounts ? [[item.lineKey, amounts]] : [];
  }));

  return {
    snapshot: {
      importedWeeklyPlanId: input.importedWeeklyPlanId,
      recipes: input.recipes,
      items,
    },
    lines: lines.map((line): GroceryPreviewLine => {
      const amounts = amountsFor(line.name, line.unit);
      const pantryItemName = line.pantryItemId ? pantryItemNames.get(line.pantryItemId) : undefined;
      return {
        ...line,
        ...(amounts ? { pantryAmounts: amounts } : {}),
        ...(pantryItemName ? { pantryItemName } : {}),
        ...(stapleLineIds.has(line.id) ? { isStaple: true as const } : {}),
      };
    }),
    recipes: effectiveRecipes.map(({ id, name, servings }) => ({ id, name, servings: servings ?? null })),
    ...(mealsToBuy.length ? { simpleMeals: mealsToBuy.map(({ id, name }) => ({ id, name })) } : {}),
    recipeCount: allRecipes.length,
    recommendations,
    pantryCoverage,
    ...(Object.keys(itemPantryAmounts).length ? { itemPantryAmounts } : {}),
  };
}

export async function previewGroceryList(userId: string, id: string, input: GroceryListPreviewInput) {
  const [list, recipes, pantryItems, staples, simpleMeals] = await Promise.all([
    getGroceryList(userId, id),
    listRecipes(userId),
    listPantryItems(userId),
    getStapleNames(userId),
    getImportedSimpleMeals(userId, input.importedWeeklyPlanId),
  ]);
  if (!list) {throw new NamedGroceryListNotFoundError();}
  if (!simpleMeals) {throw new GroceryListPreviewReferenceError();}
  return buildGroceryListPreview(list, recipes, pantryItems, input, staples, simpleMeals);
}
