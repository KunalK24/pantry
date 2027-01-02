import { z } from "zod";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";

const requiredString = (maximum: number) =>
  z.string().trim().min(1).max(maximum);
const optionalValue = (maximum: number) =>
  z.string().trim().max(maximum).nullable();

const groceryListRecipeInputSchema = z.object({
  recipeId: z.cuid(),
  source: z.enum(["MANUAL", "WEEKLY_PLAN"]),
  plannedServings: z.number().int().min(1).max(10_000).nullable().optional(),
});

export const groceryItemInputSchema = z.object({
  lineKey: requiredString(500),
  name: requiredString(200).transform(titleCaseIngredientName),
  baseQuantity: z.string().trim().max(100).transform((value) => formatIngredientQuantity(value) ?? ""),
  baseUnit: z.string().trim().max(100),
  quantityOverride: optionalValue(100).transform((value) => formatIngredientQuantity(value)),
  unitOverride: optionalValue(100),
  checked: z.boolean(),
  dismissed: z.boolean(),
  pantryItemId: z.cuid().nullable(),
  /** Lets an undone removal stay linked to what was already moved to the pantry. */
  purchaseInstanceId: z.string().max(100).optional(),
});

export const groceryListInputSchema = z
  .object({
    importedWeeklyPlanId: z.cuid().nullable(),
    recipes: z.array(groceryListRecipeInputSchema).max(200),
    items: z.array(groceryItemInputSchema).max(1000),
  })
  .superRefine(({ items }, context) => {
    const lineKeys = new Set<string>();

    items.forEach((item, index) => {
      if (lineKeys.has(item.lineKey)) {
        context.addIssue({
          code: "custom",
          message: "Grocery item line keys must be unique",
          path: ["items", index, "lineKey"],
        });
      }

      lineKeys.add(item.lineKey);
    });
  });

export type GroceryListInput = z.infer<typeof groceryListInputSchema>;

export const namedGroceryListSaveSchema = groceryListInputSchema.safeExtend({
  expectedRevision: z.number().int().nonnegative(),
});

export type NamedGroceryListSaveInput = z.infer<typeof namedGroceryListSaveSchema>;
