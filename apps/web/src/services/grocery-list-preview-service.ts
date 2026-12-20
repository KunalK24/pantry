import {
  calculateGroceryLines,
  calculateRecipeRecommendations,
  coveredQuantity,
  type GroceryLineCalculation,
  type PantryItemForGroceryList,
  type RecipeForGroceryList,
  type RationalMultiplier,
} from "@/lib/grocery-list";
import { normalizeGroceryIngredientName } from "@/lib/ingredient-normalization";
import { prisma } from "@/lib/prisma";
import type { GroceryListPreviewInput } from "@/schemas/grocery-list-preview";
import { listPantryItems } from "@/services/pantry-item-service";
import { listRecipes } from "@/services/recipe-service";
import { getGroceryList, NamedGroceryListNotFoundError } from "@/services/named-grocery-list-service";

type SavedList = NonNullable<Awaited<ReturnType<typeof getGroceryList>>>;
type SavedItem = Pick<SavedList["items"][number],
  "lineKey" | "name" | "baseQuantity" | "baseUnit" | "quantityOverride" |
  "unitOverride" | "checked" | "dismissed" | "pantryItemId">;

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

function signature(name: string, unit: string) {
  return JSON.stringify([
    normalizeGroceryIngredientName(name, unit).normalizedName,
    unit.trim().replace(/\s+/gu, " ").toLocaleLowerCase(),
  ]);
}

function savedStateForLines(lines: GroceryLineCalculation[], items: SavedItem[]) {
  const lineIds = new Set(lines.map((line) => line.id));
  const savedById = new Map(items.map((item) => [item.lineKey, item]));
  const oldBySignature = new Map<string, SavedItem[]>();
  const newBySignature = new Map<string, GroceryLineCalculation[]>();

  for (const item of items) {
    if (lineIds.has(item.lineKey) || item.lineKey.startsWith("custom:")) {continue;}
    const key = signature(item.name, item.baseUnit);
    oldBySignature.set(key, [...(oldBySignature.get(key) ?? []), item]);
  }
  for (const line of lines) {
    if (savedById.has(line.id)) {continue;}
    const key = signature(line.name, line.unit);
    newBySignature.set(key, [...(newBySignature.get(key) ?? []), line]);
  }

  for (const [key, newLines] of newBySignature) {
    const oldItems = oldBySignature.get(key) ?? [];
    if (newLines.length === 1 && oldItems.length === 1) {
      savedById.set(newLines[0].id, oldItems[0]);
    }
  }
  return savedById;
}

export function buildGroceryListPreview(
  list: { items: SavedItem[] },
  allRecipes: RecipeForGroceryList[],
  pantryItems: PantryItemForGroceryList[],
  input: GroceryListPreviewInput,
) {
  const recipesById = new Map(allRecipes.map((recipe) => [recipe.id, recipe]));
  const counts = new Map<string, number>();
  for (const occurrence of input.recipes) {
    counts.set(occurrence.recipeId, (counts.get(occurrence.recipeId) ?? 0) + 1);
  }
  const effectiveRecipes = [...counts.keys()].map((id) => recipesById.get(id));
  if (effectiveRecipes.some((recipe) => !recipe)) {throw new GroceryListPreviewReferenceError();}
  const multipliers = new Map<string, RationalMultiplier>();
  for (const occurrence of input.recipes) {
    const recipe = recipesById.get(occurrence.recipeId)!;
    const numerator = BigInt(
      occurrence.plannedServings && recipe.servings
        ? occurrence.plannedServings : 1,
    );
    const denominator = BigInt(
      occurrence.plannedServings && recipe.servings
        ? recipe.servings : 1,
    );
    const previous = multipliers.get(recipe.id) ?? { numerator: BigInt(0), denominator: BigInt(1) };
    multipliers.set(recipe.id, {
      numerator: previous.numerator * denominator + numerator * previous.denominator,
      denominator: previous.denominator * denominator,
    });
  }

  const selectedPantryItemIds = new Set(input.selectedPantryItemIds);
  const pantryIds = new Set(pantryItems.map((item) => item.id));
  if ([...selectedPantryItemIds].some((id) => !pantryIds.has(id))) {
    throw new GroceryListPreviewReferenceError();
  }

  const calculatedLines = calculateGroceryLines(
    effectiveRecipes.filter((recipe): recipe is RecipeForGroceryList => Boolean(recipe)),
    pantryItems,
    selectedPantryItemIds,
    multipliers,
  );
  const neededLines = calculateGroceryLines(
    effectiveRecipes.filter((recipe): recipe is RecipeForGroceryList => Boolean(recipe)),
    [],
    new Set<string>(),
    multipliers,
  );
  const remainingById = new Map(calculatedLines.map((line) => [line.id, line]));
  const pantryNames = new Set(pantryItems.map((item) => item.normalizedName ??
    normalizeGroceryIngredientName(item.name, item.unit).normalizedName));
  const tentativeNames = new Set(calculatedLines.filter((line) => line.coverage === "tentative")
    .map((line) => normalizeGroceryIngredientName(line.name, line.unit).normalizedName));
  const pantryCoverage = neededLines.filter((line) => pantryNames.has(
    normalizeGroceryIngredientName(line.name, line.unit).normalizedName)).map((line) => {
    const remaining = remainingById.get(line.id);
    const name = normalizeGroceryIngredientName(line.name, line.unit).normalizedName;
    const isComparable = line.calculation === "computed" && !tentativeNames.has(name) &&
      (!remaining || (remaining.calculation === "computed" && remaining.unit === line.unit));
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
  const savedById = savedStateForLines(calculatedLines, list.items);
  const calculatedItems = calculatedLines.map((line) => {
    const previous = savedById.get(line.id);
    const sameBase = previous?.baseQuantity === line.quantity && previous.baseUnit === line.unit;
    return {
      lineKey: line.id,
      name: line.name,
      baseQuantity: line.quantity,
      baseUnit: line.unit,
      quantityOverride: previous?.quantityOverride !== null && previous?.quantityOverride !== previous?.baseQuantity
        ? previous?.quantityOverride ?? null : null,
      unitOverride: previous?.unitOverride !== null && previous?.unitOverride !== previous?.baseUnit
        ? previous?.unitOverride ?? null : null,
      checked: sameBase ? previous.checked : false,
      // "I have enough" only answers for the amount that was shown.
      dismissed: (previous?.dismissed ?? false) && (sameBase || !line.pantryCheck),
      pantryItemId: line.pantryItemId ?? null,
    };
  });
  const manualItems = list.items.filter((item) => item.lineKey.startsWith("custom:"));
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
  const recommendations = calculateRecipeRecommendations(
    allRecipes,
    pantryItems,
    lines.filter((line) => !dismissedIds.has(line.id)),
    new Set(counts.keys()),
  ).map((recommendation) => ({
    recipeId: recommendation.recipe.id,
    name: recommendation.recipe.name,
    pantryCoveredNames: recommendation.pantryCoveredNames,
    ...(recommendation.tentativePantryNames
      ? { tentativePantryNames: recommendation.tentativePantryNames } : {}),
    groceryOverlapNames: recommendation.groceryOverlapNames,
    missingNames: recommendation.missingNames,
    total: recommendation.total,
  }));

  return {
    snapshot: {
      importedWeeklyPlanId: input.importedWeeklyPlanId,
      recipes: input.recipes,
      items,
    },
    lines,
    recommendations,
    pantryCoverage,
  };
}

export async function previewGroceryList(userId: string, id: string, input: GroceryListPreviewInput) {
  const list = await getGroceryList(userId, id);
  if (!list) {throw new NamedGroceryListNotFoundError();}

  const [recipes, pantryItems, importedPlanCount] = await Promise.all([
    listRecipes(userId),
    listPantryItems(userId),
    input.importedWeeklyPlanId
      ? prisma.weeklyPlan.count({ where: { userId, id: input.importedWeeklyPlanId } })
      : Promise.resolve(1),
  ]);
  if (importedPlanCount !== 1) {throw new GroceryListPreviewReferenceError();}
  return buildGroceryListPreview(list, recipes, pantryItems, input);
}
