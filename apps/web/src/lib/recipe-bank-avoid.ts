import type { AvoidGroup, Diet } from "@pantry/shared/recipe-bank";

import { identifyIngredient, singular } from "@/lib/ingredient-identity";
import type { BankRecipe } from "@/lib/recipe-bank";

const PASTA = "pasta(?! sauce)|spaghetti|penne|fusilli|macaroni|couscous";

/**
 * Which of the collection's ingredients count as each food, including foods usually made with it. When brands
 * differ, the recipe is left out. Oils are not counted as soy. See docs/recipe-bank.md.
 */
const GROUPS: Record<AvoidGroup, RegExp> = {
  meat: /\b(?:beef|sirloin|pork|ham|bacon|sausage|lamb|chicken|turkey)\b/u,
  fish: /\b(?:fish|salmon|tuna|cod|tilapia|anchov(?:y|ies)|worcestershire)\b/u,
  shellfish: /\b(?:shrimp|prawns?|crab|lobster|clams?|mussels?|scallops?|oysters?)\b/u,
  dairy: /\b(?:milk|buttermilk|cheese|yogurt|butter|cream|margarine|whipped topping)\b/u,
  eggs: /\b(?:eggs?|mayonnaise)\b/u,
  gluten: new RegExp(`\\b(?:flour|${PASTA}|breadcrumbs|croutons|pitas?|graham|cornflakes|oats|soy sauce|bouillon|worcestershire)\\b`, "u"),
  nuts: /\b(?:walnuts?|pecans?|almonds?|cashews?|hazelnuts?|pistachios?|pine nuts|peanuts?)\b/u,
  soy: /\b(?:soy|tofu|edamame|margarine|mayonnaise|bouillon|breadcrumbs|worcestershire)\b/u,
};

/** What each diet leaves out. Cheese counts as vegetarian. */
const DIETS: Record<Diet, RegExp[]> = {
  pescatarian: [GROUPS.meat],
  vegetarian: [GROUPS.meat, GROUPS.fish, GROUPS.shellfish],
  vegan: [GROUPS.meat, GROUPS.fish, GROUPS.shellfish, GROUPS.dairy, GROUPS.eggs, /\b(?:honey|gelatin)\b/u],
};

/** Everyday words that cover more than ingredients with the word in their name. */
const TYPED: Record<string, RegExp[]> = {
  dairy: [GROUPS.dairy], milk: [GROUPS.dairy], lactose: [GROUPS.dairy],
  egg: [GROUPS.eggs],
  gluten: [GROUPS.gluten], wheat: [GROUPS.gluten],
  nut: [GROUPS.nuts], "tree nut": [GROUPS.nuts],
  soy: [GROUPS.soy], soya: [GROUPS.soy], soybean: [GROUPS.soy],
  meat: [GROUPS.meat], "red meat": [/\b(?:beef|sirloin|pork|ham|bacon|sausage|lamb)\b/u], poultry: [/\b(?:chicken|turkey)\b/u],
  beef: [/\b(?:beef|sirloin)\b/u],
  fish: [GROUPS.fish], anchovy: [/\bworcestershire\b/u], seafood: [GROUPS.fish, GROUPS.shellfish],
  shellfish: [GROUPS.shellfish], prawn: [/\bshrimp\b/u],
  pasta: [new RegExp(`\\b(?:${PASTA})\\b`, "u")], noodle: [new RegExp(`\\b(?:${PASTA})\\b`, "u")],
  bread: [/\b(?:breadcrumbs|croutons|pitas?)\b/u],
  corn: [/\b(?:corn|cornstarch|cornflakes|masa)\b/u],
  tomato: [/\b(?:tomato(?:es)?|ketchup|pasta sauce)\b/u],
  alcohol: [/\bwine\b/u],
};
/** Ingredients with the same word that people do not mean. */
const NOT_MEANT: Record<string, RegExp> = {
  olive: /\bolive oil\b/u,
  pepper: /\b(?:black|white|cayenne) pepper\b|\bpepper flakes\b|\bcrushed red pepper\b/u,
};

/** Foods that only appear in a recipe's steps. */
const ONLY_IN_STEPS: Record<string, string[]> = { "nhlbi-zesty-tomato-soup": ["whole-wheat croutons"] };

const asWords = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").map(singular).join(" ");

/** The ingredient without its note, which can name another food, as in "breadcrumbs, for the beef meatballs". */
const ingredientName = (name: string) => name.split(",")[0].toLowerCase();

function typedFoodTest(food: string): (ingredient: string) => boolean {
  // "No nuts" and "nut-free" both mean nuts.
  const named = food.toLowerCase().replace(/^no\s+|[\s-]+free$/gu, "");
  const typed = asWords(named);
  if (!typed) {
    return () => false;
  }
  // Also finds other names for the same thing, such as scallions and green onions.
  const wanted = [...new Set([typed, ...(typed === "pepper" ? [] : [identifyIngredient(named).normalizedName])])];
  return (ingredient) => {
    if (TYPED[typed]?.some((pattern) => pattern.test(ingredient))) {
      return true;
    }
    if (NOT_MEANT[typed]?.test(ingredient)) {
      return false;
    }
    const names = [asWords(ingredient), identifyIngredient(ingredient).normalizedName];
    return wanted.some((words) => names.some((name) => ` ${name} `.includes(` ${words} `)));
  };
}

/** Whether a recipe has none of these foods and fits the diet, as far as its ingredients say. Optional ingredients count. */
export function avoidsFoods(groups: readonly AvoidGroup[], foods: readonly string[], diet: Diet | null = null): (recipe: Pick<BankRecipe, "id" | "ingredients">) => boolean {
  const patterns = [...groups.map((group) => GROUPS[group]), ...(diet ? DIETS[diet] : [])];
  const tests = [...patterns.map((pattern) => (ingredient: string) => pattern.test(ingredient)), ...foods.map(typedFoodTest)];
  return ({ id, ingredients }) => {
    const names = [...ingredients.map(({ name }) => ingredientName(name)), ...(ONLY_IN_STEPS[id] ?? [])];
    return !names.some((name) => tests.some((test) => test(name)));
  };
}
