import { maxRecipeNoteLength } from "@pantry/shared/recipe";
import { z } from "zod";

import { hasValidPackageCorrection, ingredientDetailsFields } from "@/schemas/ingredient-details";

export const recipeInputSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    description: z
      .string()
      .trim()
      .max(2000)
      .transform((value) => value || undefined)
      .optional(),
    /** Empty for something that needs no steps, such as a yogurt bowl. */
    instructions: z.array(z.string().trim().min(1).max(20000)).max(100)
      .refine((steps) => steps.reduce((length, step) => length + step.length, 0) <= 20000, {
        message: "Instructions must be 20000 characters or fewer in total",
      }),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack", "dessert"]).nullable().optional(),
    timeMinutes: z.number().int().min(1).max(2_147_483_647).nullable().optional(),
    servings: z.number().int().min(1).max(10_000).nullable().optional(),
    /** The page it was imported from. Left out when editing, which keeps the saved one. */
    sourceUrl: z.url({ protocol: /^https?$/ }).max(2048).nullable().optional(),
    ingredients: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(200),
          /** Blank when the recipe gives no amount. */
          quantity: z.string().trim().max(100).default(""),
          unit: z
            .string()
            .trim()
            .max(100)
            .transform((value) => value || undefined)
            .optional(),
          ...ingredientDetailsFields,
        }),
      )
      .min(1)
      .max(100),
  })
  .superRefine((recipe, context) => {
    recipe.ingredients.forEach((ingredient, index) => {
      if (!hasValidPackageCorrection(ingredient)) {
        context.addIssue({
          code: "custom",
          message: "Package amount and unit must be supplied together",
          path: ["ingredients", index, "packageQuantity"],
        });
      }
    });
  });

/** A recipe read from a page, photo or text. One without steps was probably not read in full. */
export const importedRecipeSchema = recipeInputSchema.refine(({ instructions }) => instructions.length > 0, {
  message: "An imported recipe must have steps",
  path: ["instructions"],
});

const typedRecipeInputRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().trim().min(1).max(20000),
  }),
  z.object({
    type: z.literal("image"),
    image: z.object({
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
      data: z.string().trim().min(1),
    }),
  }),
  z.object({
    type: z.literal("url"),
    url: z
      .string()
      .trim()
      .max(2048)
      .url()
      .refine((value) => {
        let protocol: string;

        try {
          protocol = new URL(value).protocol;
        } catch {
          return false;
        }

        return protocol === "http:" || protocol === "https:";
      }, "URL must use http or https"),
  }),
]);

export const recipeInputRequestSchema = z.preprocess((value) => {
  if (
    typeof value === "object" &&
    value !== null &&
    !("type" in value) &&
    "text" in value
  ) {
    return {
      ...value,
      type: "text",
    };
  }

  return value;
}, typedRecipeInputRequestSchema);

export type RecipeInput = z.infer<typeof recipeInputSchema>;

const videoIngredientSchema = z.preprocess((value) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  const ingredient: Record<string, unknown> = { ...value };
  for (const field of ["packageQuantity", "packageUnit"] as const) {
    if (typeof ingredient[field] === "string" && !ingredient[field].trim()) {
      delete ingredient[field];
    }
  }
  if (!("packageQuantity" in ingredient) || !("packageUnit" in ingredient)) {
    delete ingredient.packageQuantity;
    delete ingredient.packageUnit;
  }
  return ingredient;
}, recipeInputSchema.shape.ingredients.element);

export const videoRecipeDraftSchema = z.object({
  ...recipeInputSchema.shape,
  name: z.string().trim().max(200),
  instructions: z.array(z.string().trim().min(1).max(20000)).max(100),
  ingredients: z.array(videoIngredientSchema).max(100),
}).superRefine((recipe, context) => {
  recipe.ingredients.forEach((ingredient, index) => {
    if (!hasValidPackageCorrection(ingredient)) {
      context.addIssue({
        code: "custom",
        message: "Package amount and unit must be supplied together",
        path: ["ingredients", index, "packageQuantity"],
      });
    }
  });
});

export type VideoRecipeDraft = z.infer<typeof videoRecipeDraftSchema>;

/** One small change to a recipe that leaves the rest alone. */
export const recipePatchSchema = z.union([
  z.object({ isFavorite: z.boolean() }).strict(),
  // Names the one note to change, so a device with an older copy cannot undo the others.
  z.object({
    note: z.object({
      before: z.string().max(maxRecipeNoteLength).nullable(),
      after: z.string().trim().max(maxRecipeNoteLength).transform((value) => value || null).nullable(),
    }).strict().refine(({ before, after }) => before !== null || after !== null, "Write a note first"),
  }).strict(),
]);

export type RecipeInputRequest = z.infer<typeof recipeInputRequestSchema>;

export const recipeIdSchema = z.cuid();
