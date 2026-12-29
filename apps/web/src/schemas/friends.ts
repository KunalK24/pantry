import { isInviteToken, MAX_REPORT_DETAILS, reportReasons } from "@pantry/shared/friends";
import { z } from "zod";

import { pageFields } from "@/schemas/list-page";
import { recipeIdSchema } from "@/schemas/recipe";

export const personIdSchema = z.cuid();
export const inviteTokenSchema = z.object({ token: z.string().refine(isInviteToken) });

/** Query for `GET /api/friends/recipes`. */
export const friendRecipeQuerySchema = z.object({ ...pageFields, friendId: personIdSchema.optional() });
export type FriendRecipeQuery = z.infer<typeof friendRecipeQuerySchema>;

export const shareRecipesSchema = z.object({
  recipeIds: z.array(recipeIdSchema).min(1).max(500),
  isShared: z.boolean(),
});
export type ShareRecipesInput = z.infer<typeof shareRecipesSchema>;

export const reportSchema = z.object({
  /** Reports the recipe when given, and otherwise the person. */
  recipeId: recipeIdSchema.optional(),
  friendId: personIdSchema.optional(),
  reason: z.enum(reportReasons.map(({ value }) => value)),
  details: z.string().trim().max(MAX_REPORT_DETAILS).transform((value) => value || undefined).optional(),
}).refine(({ recipeId, friendId }) => Boolean(recipeId) !== Boolean(friendId));
export type ReportInput = z.infer<typeof reportSchema>;
