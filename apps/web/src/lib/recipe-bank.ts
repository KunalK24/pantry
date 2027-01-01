import type { RecipeMealType } from "@pantry/shared/recipe";

import data from "@/data/recipe-bank.json";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";
import type { ListedRecipe } from "@/services/recipe-service";

type BankIngredient = {
  name: string;
  quantity: string | null;
  unit: string | null;
  packageQuantity?: string;
  packageUnit?: "oz";
};

export type BankRecipe = {
  id: string;
  name: string;
  description: string;
  mealType: RecipeMealType | null;
  timeMinutes: number;
  servings: number;
  sourceUrl: string;
  ingredients: BankIngredient[];
  instructions: string[];
};

/** Recipes checked by hand before they are added. See docs/recipe-bank.md. */
export const bankRecipes = data as BankRecipe[];

const bankById = new Map(bankRecipes.map((recipe) => [recipe.id, recipe]));

export function findBankRecipe(id: string): BankRecipe | undefined {
  return bankById.get(id);
}

/** The same shape as someone's own recipes, so both are matched against a pantry in one way. */
export const listedBankRecipes: ListedRecipe[] = bankRecipes.map(({ id, name, description, mealType, timeMinutes, servings, ingredients }) => ({
  id,
  name,
  description,
  mealType,
  timeMinutes,
  servings,
  isFavorite: false,
  isShared: false,
  updatedAt: new Date(0),
  imageUrl: null,
  imageVersion: null,
  ingredients: ingredients.map((ingredient) => ({
    name: titleCaseIngredientName(ingredient.name),
    normalizedName: identifyIngredient(ingredient.name, ingredient.unit).normalizedName,
    quantity: ingredient.quantity,
    unit: ingredient.unit,
    brand: null,
    modifiers: [],
    packageQuantity: ingredient.packageQuantity ?? null,
    packageUnit: ingredient.packageUnit ?? null,
  })),
}));
