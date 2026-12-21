import { z } from "zod";
import { pantryItemLocationSchema } from "@/schemas/pantry-item";

export const groceryListNameSchema = z.object({
  name: z.string().trim().min(1).max(100),
});

export const groceryListRenameSchema = groceryListNameSchema.extend({
  expectedRevision: z.number().int().nonnegative(),
});

export const groceryListIdSchema = z.cuid();

export const groceryListLineKeySchema = z.string().trim().min(1).max(500);

export const groceryItemCheckedSchema = z.object({
  checked: z.boolean(),
  /** Omit to apply the tick on top of changes from other devices. */
  expectedRevision: z.number().int().nonnegative().optional(),
});

export type GroceryItemCheckedInput = z.infer<typeof groceryItemCheckedSchema>;

export const groceryShoppingCycleSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
});

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
});

export const groceryTransferSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  shoppingCycle: z.number().int().positive(),
  items: z.array(z.object({
    lineKey: groceryListLineKeySchema,
    purchaseInstanceId: z.uuid(),
    quantity: z.string().trim().min(1).max(100),
    unit: z.string().trim().max(100),
    location: pantryItemLocationSchema.nullable(),
    expiresOn: calendarDate.nullable(),
    action: z.enum(["create", "merge"]),
    pantryItemId: z.cuid().optional(),
  }).superRefine((item, context) => {
    if (item.action === "merge" && !item.pantryItemId) {
      context.addIssue({ code: "custom", path: ["pantryItemId"], message: "Choose a pantry item to merge" });
    }
    if (item.action === "create" && item.pantryItemId) {
      context.addIssue({ code: "custom", path: ["pantryItemId"], message: "Create does not use a pantry item ID" });
    }
  })).min(1).max(100),
}).superRefine((value, context) => {
  const keys = new Set<string>();
  value.items.forEach((item, index) => {
    if (keys.has(item.lineKey)) {
      context.addIssue({ code: "custom", path: ["items", index, "lineKey"], message: "Duplicate grocery line" });
    }
    keys.add(item.lineKey);
  });
});

export type GroceryTransferInput = z.infer<typeof groceryTransferSchema>;
export type GroceryShoppingCycleInput = z.infer<typeof groceryShoppingCycleSchema>;
