import { z } from "zod";

import { MEAL_SLOTS } from "@/lib/meal-slots";

const servingsSchema = z.number().int().min(1).max(10_000);

export const cookedMealIdSchema = z.uuid();

export const cookPreviewQuerySchema = z.object({
  servings: z.coerce.number().pipe(servingsSchema).nullable(),
  /** The person's current date, used to match the recipe to a meal planned for today. */
  date: z.iso.date().nullable(),
});

export type CookPreviewQuery = z.infer<typeof cookPreviewQuerySchema>;

export const cookedMealInputSchema = z.object({
  id: cookedMealIdSchema,
  recipeId: z.cuid(),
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
);

export type CookedMealInput = z.infer<typeof cookedMealInputSchema>;
