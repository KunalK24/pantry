import { MAX_RECEIPT_LINES, MAX_RECEIPT_PHOTOS } from "@pantry/shared/receipt";
import { z } from "zod";

import { hasValidPackageCorrection, ingredientDetailsFields } from "@/schemas/ingredient-details";
import { groceryListIdSchema, groceryListLineKeySchema } from "@/schemas/named-grocery-list";
import { pantryItemIdSchema, pantryItemInputSchema, pantryItemLocationSchema } from "@/schemas/pantry-item";

export const receiptScanInputSchema = z.object({
  images: z.array(z.object({
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    data: z.string().trim().min(1),
  })).min(1).max(MAX_RECEIPT_PHOTOS),
});
export type ReceiptScanInput = z.infer<typeof receiptScanInputSchema>;

const rowId = z.number().int().nonnegative();

const nameSchema = z.string().trim().min(1).max(200);

export const receiptMatchInputSchema = z.object({
  groceryListId: groceryListIdSchema.optional(),
  rows: z.array(z.object({
    id: rowId,
    name: nameSchema,
    quantity: z.string().trim().max(100),
    unit: z.string().trim().max(100),
    packageQuantity: ingredientDetailsFields.packageQuantity,
    packageUnit: ingredientDetailsFields.packageUnit,
    location: pantryItemLocationSchema.nullable(),
  })).max(MAX_RECEIPT_LINES),
});
export type ReceiptMatchInput = z.infer<typeof receiptMatchInputSchema>;

export const receiptSaveInputSchema = z.object({
  scanId: z.uuid(),
  store: z.string().trim().max(100).nullable(),
  items: z.array(pantryItemInputSchema.safeExtend({
    rowId,
    pantryItemId: pantryItemIdSchema.optional(),
  }).refine(hasValidPackageCorrection, { path: ["packageQuantity"] })).min(1).max(MAX_RECEIPT_LINES),
  corrections: z.array(z.object({
    receiptText: z.string().trim().min(1).max(200),
    name: z.string().trim().max(200),
    isLeftOut: z.boolean(),
    unit: z.string().trim().max(100).optional(),
    packageQuantity: z.string().trim().max(20).regex(/^(?:\d+(?:\.\d+)?)?$/u).optional(),
    packageUnit: z.string().trim().max(20).optional(),
    location: z.string().trim().max(60).optional(),
  })).max(MAX_RECEIPT_LINES),
  groceryList: z.object({
    id: groceryListIdSchema,
    ticks: z.array(z.object({ rowId, lineKey: groceryListLineKeySchema, purchaseInstanceId: z.uuid() })).min(1).max(MAX_RECEIPT_LINES),
  }).optional(),
});
export type ReceiptSaveInput = z.infer<typeof receiptSaveInputSchema>;
