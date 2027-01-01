import { reportReasons, urgentReportReasons } from "@pantry/shared/friends";
import { z } from "zod";

import { findBankRecipe } from "@/lib/recipe-bank";
import { expiredReportPhotos, PHOTO_DAYS_AFTER_CLOSING } from "@/lib/report-evidence";

import type { connectToDatabase } from "./access-database";
import { confirm } from "./confirm";
import { findCopies, findCopiesFrom } from "./recipe-copies";
import { showPhoto } from "./show-photo";

type Database = Awaited<ReturnType<typeof connectToDatabase>>["prisma"];

const HOUR_MS = 60 * 60 * 1000;

/** What a report kept. Reports from before photos were saved have no email address. */
const snapshotSchema = z.object({
  personName: z.string().nullable(),
  personEmail: z.string().optional(),
  recipe: z.object({
    name: z.string(),
    description: z.string().nullable(),
    instructions: z.array(z.string()),
    sourceUrl: z.string().nullable(),
    ingredients: z.array(z.string()),
  }).optional(),
});

export const formatDate = (date: Date) => date.toISOString().slice(0, 10);

export const reasonLabel = (reason: string) => reportReasons.find(({ value }) => value === reason)?.label ?? reason;

/** People write this text, so anything that could control the terminal is removed. */
export const plainText = (text: string) => text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (character) => (character === "\n" ? character : ""));

const oneLine = (text: string) => plainText(text.replace(/\s+/g, " "));

function formatWait(createdAt: Date) {
  const hours = Math.floor((Date.now() - createdAt.getTime()) / HOUR_MS);
  if (hours < 1) {
    return "under an hour";
  }
  const [count, unit] = hours < 48 ? [hours, "hour"] : [Math.floor(hours / 24), "day"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

function describeSubject(snapshot: unknown) {
  const { personName, personEmail, recipe } = snapshotSchema.parse(snapshot);
  const person = oneLine([personName ?? "No name", personEmail && `(${personEmail})`].filter(Boolean).join(" "));
  return recipe ? `recipe “${oneLine(recipe.name)}” by ${person}` : `person ${person}`;
}

/** Runs with every command, so photos don't wait for the next report to be cleared. */
export async function deleteExpiredPhotos(prisma: Database) {
  const { count } = await prisma.reportPhoto.deleteMany({ where: expiredReportPhotos() });
  if (count > 0) {
    console.log(`Deleted ${count} report ${count === 1 ? "photo" : "photos"} from reports closed over ${PHOTO_DAYS_AFTER_CLOSING} days ago.`);
  }
}

/** Stops anything that would delete or change what a locked report covers. */
export async function assertNotHeld(prisma: Database, { userId, recipeIds = [] }: { userId?: string; recipeIds?: string[] }) {
  const report = await prisma.contentReport.findFirst({
    where: {
      heldAt: { not: null },
      OR: [
        ...(userId ? [{ reportedUserId: userId }] : []),
        { recipeId: { in: recipeIds } },
        { holds: { some: { recipeId: { in: recipeIds } } } },
      ],
    },
    select: { id: true },
  });
  if (report) {
    throw new Error(`This is locked as evidence for report ${report.id}. Nothing was changed. To unlock it, see: pnpm moderate --release ${report.id}`);
  }
}

export async function listReports(prisma: Database) {
  const reports = await prisma.contentReport.findMany({
    where: { closedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, createdAt: true, reason: true, heldAt: true, snapshot: true },
  });
  if (reports.length === 0) {
    console.log("No open reports.");
    return;
  }
  const isUrgent = ({ reason }: { reason: string }) => urgentReportReasons.has(reason);
  for (const report of [...reports.filter(isUrgent), ...reports.filter((report) => !isUrgent(report))]) {
    const { id, createdAt, reason, heldAt, snapshot } = report;
    const flags = `${isUrgent(report) ? "URGENT  " : ""}${heldAt ? "LOCKED  " : ""}`;
    console.log(`${id}  waiting ${formatWait(createdAt)}  ${flags}${reasonLabel(reason)}\n  ${describeSubject(snapshot)}`);
  }
}

async function findReport(prisma: Database, id: string) {
  const report = await prisma.contentReport.findUnique({
    where: { id },
    select: {
      id: true, createdAt: true, reason: true, details: true, snapshot: true, recipeId: true, reportedUserId: true,
      closedAt: true, closingNote: true, heldAt: true,
      reporter: { select: { email: true } },
      photo: { select: { mimeType: true } },
      _count: { select: { holds: true } },
    },
  });
  if (!report) {
    throw new Error(`No report found with the ID "${id}". Nothing was changed.`);
  }
  return report;
}

export async function showReport(prisma: Database, id: string) {
  const report = await findReport(prisma, id);
  const { recipe } = snapshotSchema.parse(report.snapshot);
  const live = report.recipeId
    ? await prisma.recipe.findUnique({ where: { id: report.recipeId }, select: { savedFromRecipeId: true, savedFromUser: { select: { email: true } } } })
    : null;
  const status = report.closedAt ? `closed ${formatDate(report.closedAt)}: ${report.closingNote ?? ""}` : `open, waiting ${formatWait(report.createdAt)}`;
  console.log([
    `Report ${report.id}`,
    `Status: ${status}`,
    ...(report.heldAt ? [`Locked as evidence since ${formatDate(report.heldAt)}, hiding saved copies: ${report._count.holds}`] : []),
    `Reason: ${urgentReportReasons.has(report.reason) ? "URGENT  " : ""}${reasonLabel(report.reason)}`,
    `About: ${describeSubject(report.snapshot)}`,
    `Person ID: ${report.reportedUserId ?? "account deleted"}`,
    ...(report.recipeId ? [`Recipe ID: ${report.recipeId}`] : []),
    ...(live?.savedFromRecipeId && !findBankRecipe(live.savedFromRecipeId) ? [`Copied from: recipe ${live.savedFromRecipeId} by ${live.savedFromUser?.email ?? "a deleted account"}. Check that one too`] : []),
    `Reported by: ${report.reporter?.email ?? "account deleted"}`,
    `Photo: ${report.photo ? "saved. Add --photo to open it, blurred" : "none saved"}`,
    `Details: ${plainText(report.details ?? "None given")}`,
    ...(recipe ? [
      "\nThe recipe when it was reported:",
      ...[recipe.name, recipe.description, recipe.sourceUrl, ...recipe.ingredients.map((line) => `- ${line}`), ...recipe.instructions]
        .filter((line) => line !== null).map(plainText),
    ] : []),
  ].join("\n"));
}

export async function showReportPhoto(prisma: Database, id: string) {
  const { reason } = await findReport(prisma, id);
  const photo = await prisma.reportPhoto.findUnique({ where: { reportId: id }, select: { data: true, mimeType: true } });
  if (!photo) {
    throw new Error("This report has no saved photo.");
  }
  const isChildSafety = reason === "child-safety";
  if (isChildSafety && !(await confirm("This is a child safety report. If you already know it shows abuse, answer no and follow your moderation guide. Open the photo?"))) {
    console.log("Not opened.");
    return;
  }
  await showPhoto(photo);
}

export async function closeReport(prisma: Database, id: string, note: string) {
  // Only an open report can be closed, so an earlier note is never replaced.
  const { count } = await prisma.contentReport.updateMany({ where: { id, closedAt: null }, data: { closedAt: new Date(), closingNote: note } });
  if (count === 0) {
    const { closedAt } = await findReport(prisma, id);
    throw new Error(`This report was already closed${closedAt ? ` on ${formatDate(closedAt)}` : ""}. Nothing was changed.`);
  }
  const { photo, heldAt } = await findReport(prisma, id);
  console.log(`Closed.${photo ? ` ${heldAt ? "Its photo is kept while the report is locked." : `Its photo will be deleted after ${PHOTO_DAYS_AFTER_CLOSING} days.`}` : ""}`);
}

/** Locks what a report covers: bans the person without deleting anything, and hides copies other people saved. */
export async function holdReport(prisma: Database, id: string) {
  const { reportedUserId: userId, recipeId, snapshot, heldAt } = await findReport(prisma, id);
  const ban = userId ? "They are banned and signed out. " : "Their account is already deleted. ";
  if (!(await confirm(`Lock ${describeSubject(snapshot)} as evidence? ${ban}Copies other people saved are hidden, even from them. Nothing is deleted.`))) {
    console.log("Nothing changed.");
    return;
  }
  const suspension = { until: null, reason: `Evidence kept for report ${id}`, createdAt: new Date() };
  await prisma.$transaction([
    prisma.contentReport.update({ where: { id }, data: { heldAt: heldAt ?? new Date() }, select: { id: true } }),
    ...(userId ? [
      prisma.userSuspension.upsert({
        where: { userId },
        create: { userId, ...suspension },
        update: suspension,
      }),
      prisma.session.deleteMany({ where: { userId } }),
    ] : []),
  ]);

  // Looked up after the ban, so nobody can save another copy in between. Running this again hides any that were missed.
  const recipeCopies = recipeId ? await findCopies(prisma, { savedFromRecipeId: recipeId }) : null;
  const copies = (recipeCopies ?? (userId ? await findCopiesFrom(prisma, userId) : [])).filter((copy) => copy.userId !== userId);
  await prisma.recipeHold.createMany({ data: copies.map((copy) => ({ recipeId: copy.id, reportId: id })), skipDuplicates: true });
  console.log(`Locked. Saved copies hidden: ${copies.length}. The report stays open until you close it.`);
}

export async function releaseReport(prisma: Database, id: string) {
  const { heldAt, closedAt } = await findReport(prisma, id);
  if (!heldAt) {
    throw new Error("This report is not locked. Nothing was changed.");
  }
  const photo = closedAt ? "Its photo is deleted once 90 days have passed since the report was closed, which may be right away." : "Its photo stays until 90 days after you close the report.";
  if (!(await confirm(`Unlock evidence locked on ${formatDate(heldAt)}? Anything reported to NCMEC must be kept for a year from that report. Hidden copies come back, and the person stays banned. ${photo}`))) {
    console.log("Nothing changed.");
    return;
  }
  await prisma.$transaction([
    prisma.contentReport.update({ where: { id }, data: { heldAt: null }, select: { id: true } }),
    prisma.recipeHold.deleteMany({ where: { reportId: id } }),
  ]);
  console.log("Unlocked. The person is still banned.");
}
