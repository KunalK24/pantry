import { reportReasons, urgentReportReasons } from "@pantry/shared/friends";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { PROFILE_PHOTO_MIME } from "@/lib/profile-photo";
import { expiredReportPhotos } from "@/lib/report-evidence";
import type { ReportInput } from "@/schemas/friends";
import { sendEmail } from "@/services/email-service";
import { FriendError, sharedWith } from "@/services/friend-service";

const MAX_REPORTS_PER_DAY = 20;

/** What was reported, as it was at the time. The photo is kept exactly as uploaded, since it may be evidence. */
async function findReported(userId: string, { recipeId, friendId }: ReportInput) {
  if (recipeId) {
    const recipe = await prisma.recipe.findFirst({
      // A join would send the photo as JSON text, which is larger than the photo itself.
      relationLoadStrategy: "query",
      where: { id: recipeId, ...sharedWith(userId) },
      select: {
        name: true, description: true, instructions: true, sourceUrl: true, userId: true, user: { select: { name: true, email: true } },
        image: { select: { data: true, mimeType: true, isFromSource: true } },
        ingredients: { orderBy: { position: "asc" }, select: { quantity: true, unit: true, ingredient: { select: { name: true } } } },
      },
    });
    if (recipe) {
      const { user, userId: ownerId, image, ingredients, ...content } = recipe;
      // Friends never see a photo from the site a recipe was imported from.
      const photo = image && !image.isFromSource ? { data: image.data, mimeType: image.mimeType } : null;
      return { userId: ownerId, photo, snapshot: {
        personName: user.name,
        personEmail: user.email,
        recipe: { ...content, ingredients: ingredients.map(({ quantity, unit, ingredient }) => [quantity, unit, ingredient.name].filter(Boolean).join(" ")) },
      } };
    }
  } else if (friendId) {
    const friendship = await prisma.friendship.findUnique({
      relationLoadStrategy: "query",
      where: { userId_friendId: { userId, friendId } },
      select: { friend: { select: { name: true, email: true, photo: { select: { data: true } } } } },
    });
    if (friendship) {
      const { name, email, photo } = friendship.friend;
      return {
        userId: friendId,
        photo: photo ? { data: photo.data, mimeType: PROFILE_PHOTO_MIME } : null,
        snapshot: { personName: name, personEmail: email },
      };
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
      ...(reported.photo ? { photo: { create: reported.photo } } : {}),
    },
    select: { id: true },
  });

  // The report is already saved, so a failed cleanup or email is logged rather than shown to the person reporting.
  await prisma.reportPhoto.deleteMany({ where: expiredReportPhotos() }).catch((error: unknown) => {
    logger.error("content_report.cleanup_failed", error);
  });
  const to = process.env.ACCESS_REQUEST_TO_EMAIL;
  try {
    if (!to) {
      throw new Error("ACCESS_REQUEST_TO_EMAIL is not configured");
    }
    const { snapshot } = reported;
    await sendEmail({
      to,
      subject: `${urgentReportReasons.has(input.reason) ? "URGENT " : ""}Pantry report: ${"recipe" in snapshot ? "a shared recipe" : "a person"}`,
      text: [
        `Reason: ${reportReasons.find(({ value }) => value === input.reason)?.label}`,
        ...(snapshot.recipe ? [`Recipe: ${snapshot.recipe.name} (${input.recipeId})`] : []),
        `Person reported: ${snapshot.personName ?? "No name"} (${reported.userId})`,
        `Reported by: ${userId}`,
        `\nDetails:\n${input.details ?? "None given"}`,
        `\nOpen it: pnpm moderate --report ${report.id}`,
        ...(input.reason === "child-safety" ? ["Read your moderation guide before you look at any photo."] : []),
      ].join("\n"),
      label: "Content report",
    });
  } catch (error) {
    logger.error("content_report.email_failed", error, { reportId: report.id });
  }
}
