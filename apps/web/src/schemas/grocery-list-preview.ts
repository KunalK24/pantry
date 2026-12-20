import { z } from "zod";

import { groceryItemInputSchema } from "@/schemas/grocery-list";

export const groceryListPreviewInputSchema = z.object({
  recipes: z.array(z.object({
    recipeId: z.cuid(),
    source: z.enum(["MANUAL", "WEEKLY_PLAN"]),
    plannedServings: z.number().int().min(1).max(10_000).nullable().optional(),
  })).max(200),
  selectedPantryItemIds: z.array(z.cuid()).max(1000),
  importedWeeklyPlanId: z.cuid().nullable(),
  /** Unsaved items to carry over. Without them, the saved items are used. */
  items: z.array(groceryItemInputSchema).max(1000).optional(),
});

export type GroceryListPreviewInput = z.infer<typeof groceryListPreviewInputSchema>;
