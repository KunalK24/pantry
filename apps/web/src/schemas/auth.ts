import { cleanAccountName, isAccountName } from "@pantry/shared/account";
import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().email().max(254);

const passwordSchema = z.string().min(8).max(200);

const nameSchema = z.string().max(500).transform(cleanAccountName).refine(isAccountName);

export const signUpSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  inviteToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

/** The app's sign-up: an invitation is optional, for when open sign-ups are turned on. */
export const mobileSignUpSchema = signUpSchema.extend({
  inviteToken: signUpSchema.shape.inviteToken.optional(),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

export const passwordResetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

export const updateProfileSchema = z.object({
  name: nameSchema,
});

export const profilePhotoSchema = z.object({
  /** The photo as base64. Both apps shrink it before sending. */
  data: z.string().min(1),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(200),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type OpenSignUpInput = Omit<SignUpInput, "inviteToken">;
export type SignInInput = z.infer<typeof signInSchema>;
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;
export type ProfilePhotoInput = z.infer<typeof profilePhotoSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
