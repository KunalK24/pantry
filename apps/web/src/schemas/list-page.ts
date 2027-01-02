import { recipeMealTypes } from "@pantry/shared/recipe";
import { avoidGroups, diets, maxAvoidedFoodLength, maxAvoidedFoods, pantryFits } from "@pantry/shared/recipe-bank";
import { z } from "zod";

export const pageFields = {
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().min(1).max(1000).optional(),
  q: z.string().trim().max(200).optional(),
};
const flag = z.enum(["true", "false"]).transform((value) => value === "true").optional();
const commaList = z.string().transform((value) => value.split(",").map((item) => item.trim()));

/** Query for `GET /api/recipes?view=summary`. */
export const recipeSummaryQuerySchema = z.object({
  ...pageFields,
  mealType: z.enum(recipeMealTypes).optional(),
  favorite: flag,
  shared: flag,
  ready: flag,
});
export type RecipeSummaryQuery = z.infer<typeof recipeSummaryQuerySchema>;

/** Query for `GET /api/recipe-bank`. */
export const bankRecipeQuerySchema = z.object({
  ...pageFields,
  fit: z.enum(pantryFits).optional(),
  diet: z.enum(diets).optional(),
  /** Food groups, then typed foods, with commas between them. */
  avoid: commaList.pipe(z.array(z.enum(avoidGroups))).optional(),
  without: commaList.pipe(z.array(z.string().min(1).max(maxAvoidedFoodLength)).max(maxAvoidedFoods)).optional(),
});
export type BankRecipeQuery = z.infer<typeof bankRecipeQuerySchema>;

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
