import { createHash, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { type ChangePasswordInput, type PasswordResetInput } from "@/schemas/auth";
import {
  hashPassword,
  hashSessionToken,
  InvalidCredentialsError,
  verifyPassword,
} from "@/services/auth-service";
import { isEmailConfigured, sendEmail } from "@/services/email-service";

const RESET_LIFETIME_MS = 60 * 60 * 1000;

export class InvalidPasswordResetError extends Error {
  constructor() {
    super("Password reset link is invalid or expired");
    this.name = "InvalidPasswordResetError";
  }
}

/** The configured public origin. Request headers are never trusted for emailed links. */
function publicOrigin(): string | null {
  const configured = process.env.APP_ORIGIN;
  if (!configured) {
    return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
  }
  try {
    const url = new URL(configured);
    const isSecure = url.protocol === "https:" || url.hostname === "localhost";
    return isSecure && url.origin === configured ? url.origin : null;
  } catch {
    return null;
  }
}

function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

export function canSendPasswordReset() {
  return isEmailConfigured() && publicOrigin() !== null;
}

/** Emails a reset link when the account exists. Callers must not reveal whether it did. */
export async function sendPasswordReset(email: string) {
  const origin = publicOrigin();
  const [user, approved] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.approvedEmail.findUnique({ where: { email }, select: { email: true } }),
  ]);
  if (!origin || !user || !approved) {
    return;
  }

  const token = randomBytes(32).toString("base64url");
  const reset = {
    tokenHash: hashResetToken(token),
    expiresAt: new Date(Date.now() + RESET_LIFETIME_MS),
  };
  await prisma.passwordResetToken.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...reset },
    update: reset,
  });

  // The token follows "#" so that browsers keep it out of server logs and referrers.
  await sendEmail({
    to: email,
    subject: "Reset your Pantry password",
    text: `Use this link to choose a new Pantry password:\n\n${origin}/reset-password#${token}\n\nThe link works once and expires in one hour. If you didn't ask for this, you can ignore this email. Your password has not changed.`,
    label: "Password reset email",
  });
}

/** Sets a new password and signs out every device. Returns the account's email. */
export async function resetPassword(input: PasswordResetInput) {
  const tokenHash = hashResetToken(input.token);
  const reset = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    select: { userId: true, expiresAt: true, user: { select: { email: true } } },
  });
  if (!reset || reset.expiresAt <= new Date()) {
    throw new InvalidPasswordResetError();
  }

  const passwordHash = await hashPassword(input.password);
  await prisma.$transaction(async (tx) => {
    const used = await tx.passwordResetToken.deleteMany({
      where: { userId: reset.userId, tokenHash },
    });
    if (used.count !== 1) {
      throw new InvalidPasswordResetError();
    }
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: reset.userId } });
  });

  return { email: reset.user.email };
}

async function requirePassword(userId: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true },
  });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new InvalidCredentialsError();
  }
  return user;
}

/** Changes the password and signs out every other device. */
export async function changePassword(
  userId: string,
  currentSessionToken: string,
  input: ChangePasswordInput,
) {
  const user = await requirePassword(userId, input.currentPassword);
  const passwordHash = await hashPassword(input.newPassword);

  await prisma.$transaction(async (tx) => {
    const changed = await tx.user.updateMany({
      where: { id: userId, passwordHash: user.passwordHash },
      data: { passwordHash },
    });
    if (changed.count !== 1) {
      throw new InvalidCredentialsError();
    }
    await tx.session.deleteMany({
      where: { userId, tokenHash: { not: hashSessionToken(currentSessionToken) } },
    });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
  });
}

/** Permanently deletes the account, everything it owns, and its invitation. */
export async function deleteAccount(userId: string, password: string) {
  const { email } = await requirePassword(userId, password);

  await prisma.$transaction(async (tx) => {
    // Recipe ingredients block recipe deletion, so they are removed before the
    // user. Everything else the user owns is removed with the user.
    const links = await tx.recipeIngredient.findMany({
      where: { recipe: { userId } },
      select: { ingredientId: true },
    });
    await tx.recipeIngredient.deleteMany({ where: { recipe: { userId } } });
    await tx.user.delete({ where: { id: userId } });
    await tx.ingredient.deleteMany({
      where: {
        id: { in: [...new Set(links.map((link) => link.ingredientId))] },
        recipes: { none: {} },
      },
    });
    await tx.approvedEmail.deleteMany({ where: { email } });
  }, { timeout: 30_000 });
}

/** How much this account has saved, for its own Account page. */
export async function getKitchenCounts(userId: string) {
  const [recipes, pantryItems] = await Promise.all([
    prisma.recipe.count({ where: { userId } }),
    prisma.pantryItem.count({ where: { userId } }),
  ]);
  return { recipes, pantryItems };
}
