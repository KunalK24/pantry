import { z } from "zod";

import { MEAL_SLOTS } from "@/lib/meal-slots";

const servingsSchema = z.number().int().min(1).max(10_000);

export const cookedMealIdSchema = z.uuid();
export const simpleMealIdSchema = z.uuid();

export const cookPreviewQuerySchema = z.object({
  servings: z.coerce.number().pipe(servingsSchema).nullable(),
  /** The person's current date, used to match the recipe to a meal planned for today. */
  date: z.iso.date().nullable(),
});

export type CookPreviewQuery = z.infer<typeof cookPreviewQuerySchema>;

export const cookedMealInputSchema = z.object({
  id: cookedMealIdSchema,
  recipeId: z.cuid().optional(),
  /** Set instead of a recipe for a planned meal that has none. */
  simpleMealId: simpleMealIdSchema.optional(),
  servings: servingsSchema.nullable(),
  plannedMeal: z.object({
    date: z.iso.date(),
    mealSlot: z.enum(MEAL_SLOTS).nullable(),
  }).nullable(),
  items: z.array(z.object({
    pantryItemId: z.cuid(),
    expectedQuantity: z.string().max(100).nullable(),
    expectedUnit: z.string().max(100).nullable(),
    quantity: z.string().trim().min(1).max(100),
    unit: z.string().trim().max(100).nullable(),
  })).max(500),
}).refine(
  ({ items }) => new Set(items.map((item) => item.pantryItemId)).size === items.length,
  { message: "Pantry items must be unique", path: ["items"] },
).refine(
  ({ recipeId, simpleMealId }) => Boolean(recipeId) !== Boolean(simpleMealId),
  { message: "Choose a recipe or a meal without one", path: ["recipeId"] },
);

export type CookedMealInput = z.infer<typeof cookedMealInputSchema>;
