import { reportReasons } from "@pantry/shared/friends";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import type { ReportInput } from "@/schemas/friends";
import { sendEmail } from "@/services/email-service";
import { FriendError, sharedWith } from "@/services/friend-service";

const MAX_REPORTS_PER_DAY = 20;

/** What was reported, as it was at the time. */
async function findReported(userId: string, { recipeId, friendId }: ReportInput) {
  if (recipeId) {
    const recipe = await prisma.recipe.findFirst({
      where: { id: recipeId, ...sharedWith(userId) },
      select: {
        name: true, description: true, instructions: true, sourceUrl: true, userId: true, user: { select: { name: true } },
        ingredients: { orderBy: { position: "asc" }, select: { quantity: true, unit: true, ingredient: { select: { name: true } } } },
      },
    });
    if (recipe) {
      const { user, userId: ownerId, ingredients, ...content } = recipe;
      return { userId: ownerId, snapshot: {
        personName: user.name,
        recipe: { ...content, ingredients: ingredients.map(({ quantity, unit, ingredient }) => [quantity, unit, ingredient.name].filter(Boolean).join(" ")) },
      } };
    }
  } else if (friendId) {
    const friendship = await prisma.friendship.findUnique({
      where: { userId_friendId: { userId, friendId } },
      select: { friend: { select: { name: true } } },
    });
    if (friendship) {
      return { userId: friendId, snapshot: { personName: friendship.friend.name } };
    }
  }
  throw new FriendError("not_found");
}

/** Saves a report and emails it to whoever runs Pantry. The person reported is not told. */
export async function sendReport(userId: string, input: ReportInput) {
  const reported = await findReported(userId, input);
  const recent = await prisma.contentReport.count({
    where: { reporterId: userId, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  if (recent >= MAX_REPORTS_PER_DAY) {
    throw new FriendError("limit_reached");
  }
  const report = await prisma.contentReport.create({
    data: {
      reporterId: userId,
      reportedUserId: reported.userId,
      recipeId: input.recipeId,
      reason: input.reason,
      details: input.details,
      snapshot: reported.snapshot,
    },
    select: { id: true },
  });

  // The report is already saved, so a failed email is logged rather than shown to the person reporting.
  const to = process.env.ACCESS_REQUEST_TO_EMAIL;
  try {
    if (!to) {
      throw new Error("ACCESS_REQUEST_TO_EMAIL is not configured");
    }
    const { snapshot } = reported;
    await sendEmail({
      to,
      subject: `Pantry report: ${"recipe" in snapshot ? "a shared recipe" : "a person"}`,
      text: [
        `Reason: ${reportReasons.find(({ value }) => value === input.reason)?.label}`,
        ...(snapshot.recipe ? [`Recipe: ${snapshot.recipe.name} (${input.recipeId})`] : []),
        `Person reported: ${snapshot.personName ?? "No name"} (${reported.userId})`,
        `Reported by: ${userId}`,
        `Report: ${report.id}`,
        `\nDetails:\n${input.details ?? "None given"}`,
      ].join("\n"),
      label: "Content report",
    });
  } catch (error) {
    logger.error("content_report.email_failed", error, { reportId: report.id });
  }
}
