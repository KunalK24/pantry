import { z } from "zod";

export const groceryListPreviewInputSchema = z.object({
  recipes: z.array(z.object({
    recipeId: z.cuid(),
    source: z.enum(["MANUAL", "WEEKLY_PLAN"]),
  })).max(200),
  selectedPantryItemIds: z.array(z.cuid()).max(1000),
  importedWeeklyPlanId: z.cuid().nullable(),
});

export type GroceryListPreviewInput = z.infer<typeof groceryListPreviewInputSchema>;
