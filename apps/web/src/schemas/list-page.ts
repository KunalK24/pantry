import { recipeMealTypes } from "@pantry/shared/recipe";
import { z } from "zod";

export const pageFields = {
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().min(1).max(1000).optional(),
  q: z.string().trim().max(200).optional(),
};
const flag = z.enum(["true", "false"]).transform((value) => value === "true").optional();

/** Query for `GET /api/recipes?view=summary`. */
export const recipeSummaryQuerySchema = z.object({
  ...pageFields,
  mealType: z.enum(recipeMealTypes).optional(),
  favorite: flag,
  shared: flag,
  ready: flag,
});
export type RecipeSummaryQuery = z.infer<typeof recipeSummaryQuerySchema>;

/** Query for `GET /api/pantry-items?view=page`. */
export const pantryPageQuerySchema = z.object({
  ...pageFields,
  location: z.string().trim().min(1).max(100).optional(),
  /** Only items without a location. */
  noLocation: flag,
  expiry: z.enum(["expired", "soon"]).optional(),
  /** The user's calendar date, which can differ from the server's. */
  today: z.iso.date(),
});
export type PantryPageQuery = z.infer<typeof pantryPageQuerySchema>;

export const homeQuerySchema = z.object({ date: z.iso.date() });
