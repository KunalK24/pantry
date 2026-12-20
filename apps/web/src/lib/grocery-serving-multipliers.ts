import type { RationalMultiplier } from "@/lib/grocery-list";

type Occurrence = { recipeId: string; plannedServings?: number | null };
type RecipeYield = { id: string; servings?: number | null };

function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  while (right !== BigInt(0)) {
    [left, right] = [right, left % right];
  }
  return left;
}

/** Manual and legacy occurrences each contribute one complete recipe batch. */
export function groceryRecipeMultipliers(
  occurrences: Occurrence[],
  recipes: RecipeYield[],
): Map<string, RationalMultiplier> {
  const yields = new Map(recipes.map((recipe) => [recipe.id, recipe.servings]));
  const multipliers = new Map<string, RationalMultiplier>();

  for (const occurrence of occurrences) {
    const yieldCount = yields.get(occurrence.recipeId);
    const numerator = BigInt(occurrence.plannedServings && yieldCount ? occurrence.plannedServings : 1);
    const denominator = BigInt(occurrence.plannedServings && yieldCount ? yieldCount : 1);
    const current = multipliers.get(occurrence.recipeId) ?? { numerator: BigInt(0), denominator: BigInt(1) };
    const totalNumerator = current.numerator * denominator + numerator * current.denominator;
    const totalDenominator = current.denominator * denominator;
    const divisor = greatestCommonDivisor(totalNumerator, totalDenominator);
    multipliers.set(occurrence.recipeId, {
      numerator: totalNumerator / divisor,
      denominator: totalDenominator / divisor,
    });
  }

  return multipliers;
}
