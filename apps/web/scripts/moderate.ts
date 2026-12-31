import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { isSuspended } from "@/lib/account-suspension";

import { connectToDatabase } from "./access-database";
import { confirm } from "./confirm";
import {
  assertNotHeld, closeReport, deleteExpiredPhotos, formatDate, holdReport, listReports, plainText, reasonLabel, releaseReport, showReport, showReportPhoto,
} from "./moderate-reports";
import { findCopies, findCopiesFrom, type Copy } from "./recipe-copies";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 365;
const USAGE = `Reports:
  pnpm moderate --reports                                         List open reports, urgent ones first
  pnpm moderate --report REPORT_ID                                Show one report (add --photo to open its photo, blurred)
  pnpm moderate --close REPORT_ID --note "Removed the recipe"     Mark a report as handled
  pnpm moderate --hold REPORT_ID                                  Lock as evidence: ban the person, hide saved copies, delete nothing
  pnpm moderate --release REPORT_ID                               Unlock evidence
People and recipes (use an email address, or the ID from a report):
  pnpm moderate person@example.com                                Show their status, shared recipes and reports about them
  pnpm moderate person@example.com --suspend 7 --reason "Spam"    Suspend for a number of days
  pnpm moderate person@example.com --ban --reason "Hate speech"   Ban, and delete the copies other people saved of their recipes
                                                                  (add --keep-copies to leave those copies)
  pnpm moderate person@example.com --lift                         End a suspension or ban
  pnpm moderate --list                                            Show everyone suspended or banned
  pnpm moderate person@example.com --remove-photo                 Delete their profile photo
  pnpm moderate --remove-recipe RECIPE_ID                         Delete a recipe and its photo
  pnpm moderate --remove-recipe RECIPE_ID --with-copies           Also delete the copies other people saved
Add --dev to use the dev database.`;

type Database = Awaited<ReturnType<typeof connectToDatabase>>["prisma"];
type Person = { id: string; email: string };

const KEEP_EVIDENCE = "This can’t be undone. If it may be illegal, answer no and lock the report with --hold first.";

function describe(suspension: { until: Date | null; reason: string } | null) {
  if (!isSuspended(suspension)) {
    return "active";
  }
  return `${suspension.until ? `suspended until ${formatDate(suspension.until)}` : "banned"} (${suspension.reason})`;
}

async function findPerson(prisma: Database, person: string) {
  const user = await prisma.user.findUnique({
    where: person.includes("@") ? { email: person.trim().toLowerCase() } : { id: person },
    select: { id: true, email: true, name: true, suspension: { select: { until: true, reason: true } } },
  });
  if (!user) {
    throw new Error(`No account found for "${person}". Nothing was changed.`);
  }
  return user;
}

async function listSuspended(prisma: Database) {
  const suspensions = await prisma.userSuspension.findMany({
    orderBy: { createdAt: "desc" },
    select: { until: true, reason: true, user: { select: { email: true } } },
  });
  const active = suspensions.filter(isSuspended);
  if (active.length === 0) {
    console.log("Nobody is suspended or banned.");
  }
  for (const suspension of active) {
    console.log(`${suspension.user.email}  ${describe(suspension)}`);
  }
}

async function showReports(prisma: Database, { id }: Person) {
  const reports = await prisma.contentReport.findMany({
    where: { reportedUserId: id },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, reason: true, details: true, recipeId: true, closedAt: true, heldAt: true },
  });
  console.log(reports.length ? "Reports about them:" : "No reports about them.");
  for (const { id: reportId, createdAt, reason, details, recipeId, closedAt, heldAt } of reports) {
    const status = [closedAt ? "closed" : "open", ...(heldAt ? ["locked"] : [])].join(", ");
    const subject = recipeId ? `recipe ${recipeId}` : "person";
    console.log(`  ${formatDate(createdAt)}  ${reportId} (${status})  ${subject}  ${reasonLabel(reason)}${details ? `: ${plainText(details)}` : ""}`);
  }
}

async function showSharedRecipes(prisma: Database, { id }: Person) {
  const recipes = await prisma.recipe.findMany({
    where: { userId: id, share: { isNot: null } },
    orderBy: { share: { sharedAt: "desc" } },
    select: { id: true, name: true, image: { select: { recipeId: true } } },
  });
  console.log(recipes.length ? "Recipes friends can see:" : "No shared recipes.");
  for (const recipe of recipes) {
    console.log(`  ${recipe.id}  ${recipe.name}${recipe.image ? " (has a photo)" : ""}`);
  }
}

async function removeProfilePhoto(prisma: Database, { id, email }: Person) {
  await assertNotHeld(prisma, { userId: id });
  if (!(await confirm(`Delete the profile photo of ${email}? ${KEEP_EVIDENCE}`))) {
    console.log("Nothing changed.");
    return;
  }
  const { count } = await prisma.userPhoto.deleteMany({ where: { userId: id } });
  console.log(count ? `Deleted the profile photo of ${email}.` : `${email} has no profile photo. Nothing changed.`);
}

const countCopies = ({ length }: Copy[]) => `${length} saved ${length === 1 ? "copy" : "copies"}`;

async function deleteRecipes(recipes: Copy[]) {
  // Loaded late because it opens the database chosen when the command started.
  const { deleteRecipe } = await import("@/services/recipe-service");
  for (const { id, userId } of recipes) {
    await deleteRecipe(userId, id);
  }
}

async function removeRecipe(prisma: Database, recipeId: string, withCopies: boolean) {
  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    select: { id: true, userId: true, name: true, user: { select: { email: true } } },
  });
  if (!recipe) {
    throw new Error(`No recipe found with the ID "${recipeId}". Nothing was changed.`);
  }
  const copies = await findCopies(prisma, { savedFromRecipeId: recipeId });
  await assertNotHeld(prisma, { userId: recipe.userId, recipeIds: [recipeId, ...(withCopies ? copies.map(({ id }) => id) : [])] });
  const copyCount = countCopies(copies);
  const removed = withCopies && copies.length ? ` and ${copyCount}` : "";
  if (!withCopies && copies.length) {
    console.log(`Other people have ${copyCount} of this recipe, which will stay. Add --with-copies to delete those too.`);
  }
  if (!(await confirm(`Delete “${recipe.name}” by ${recipe.user.email}${removed}, with any photos? ${KEEP_EVIDENCE}`))) {
    console.log("Nothing changed.");
    return;
  }

  // The original goes last, so a stopped run can be repeated.
  await deleteRecipes([...(withCopies ? copies.reverse() : []), recipe]);
  console.log(`Deleted “${recipe.name}”${removed}.`);
}

async function suspend(prisma: Database, person: Person, until: Date | null, reason: string, keepCopies: boolean) {
  const { id, email } = person;
  const removesCopies = until === null && !keepCopies;
  const copies = removesCopies ? await findCopiesFrom(prisma, id) : [];
  // A ban that keeps copies changes nothing a locked report covers. Anything else would delete evidence or let the person back in.
  if (until || removesCopies) {
    await assertNotHeld(prisma, { userId: id, recipeIds: copies.map((copy) => copy.id) });
  }
  const action = until ? `Suspend ${email} until ${formatDate(until)}` : `Ban ${email}`;
  const effect = copies.length
    ? `${countCopies(copies)} of their recipes will be deleted from other people’s accounts, with any photos. ${KEEP_EVIDENCE}`
    : "Nothing they saved is deleted.";
  if (!(await confirm(`${action}? They are signed out, and friends stop seeing them. ${effect}`))) {
    console.log("Nothing changed.");
    return;
  }
  const suspension = { until, reason, createdAt: new Date() };
  await prisma.$transaction([
    prisma.userSuspension.upsert({ where: { userId: id }, create: { userId: id, ...suspension }, update: suspension }),
    prisma.session.deleteMany({ where: { userId: id } }),
  ]);
  console.log(`${email} is now ${describe(suspension)}.`);
  if (removesCopies) {
    // Looked up again, in case someone saved one before the ban. Furthest first, so a stopped run can be repeated.
    const remaining = await findCopiesFrom(prisma, id);
    if (remaining.length > 0) {
      await deleteRecipes(remaining.reverse());
      console.log(`Deleted ${countCopies(remaining)} from other people’s accounts.`);
    }
  }
}

async function lift(prisma: Database, { id, email }: Person) {
  await assertNotHeld(prisma, { userId: id });
  const { count } = await prisma.userSuspension.deleteMany({ where: { userId: id } });
  console.log(count ? `${email} can sign in again.` : `${email} was not suspended or banned. Nothing changed.`);
}

function parseDays(value: string) {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
    throw new Error(`Give a whole number of days from 1 to ${MAX_DAYS}. To close an account for good, use --ban.`);
  }
  return new Date(Date.now() + days * DAY_MS);
}

export async function runModerate(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      dev: { type: "boolean", default: false },
      list: { type: "boolean", default: false },
      reports: { type: "boolean", default: false },
      report: { type: "string" },
      photo: { type: "boolean", default: false },
      close: { type: "string" },
      note: { type: "string" },
      hold: { type: "string" },
      release: { type: "string" },
      suspend: { type: "string" },
      ban: { type: "boolean", default: false },
      lift: { type: "boolean", default: false },
      reason: { type: "string" },
      "remove-photo": { type: "boolean", default: false },
      "remove-recipe": { type: "string" },
      "with-copies": { type: "boolean", default: false },
      "keep-copies": { type: "boolean", default: false },
    },
  });
  const isSuspending = values.suspend !== undefined;
  const recipeId = values["remove-recipe"];
  const isRemovingRecipe = recipeId !== undefined;
  const { report, close, hold, release } = values;
  const isAboutReports = values.reports || [report, close, hold, release].some((id) => id !== undefined);
  const modes = [
    values.list, isSuspending, values.ban, values.lift, values["remove-photo"], isRemovingRecipe,
    values.reports, ...[report, close, hold, release].map((id) => id !== undefined),
  ].filter(Boolean).length;
  const needsReason = isSuspending || values.ban;
  const needsPerson = !values.list && !isRemovingRecipe && !isAboutReports;
  if (modes > 1 || positionals.length !== (needsPerson ? 1 : 0) || needsReason !== Boolean(values.reason?.trim()) ||
    (values["with-copies"] && !isRemovingRecipe) || (values["keep-copies"] && !values.ban) ||
    (values.photo && report === undefined) || (close !== undefined) !== Boolean(values.note?.trim())) {
    throw new Error(USAGE);
  }
  const until = values.suspend === undefined ? null : parseDays(values.suspend);

  const { prisma } = await connectToDatabase(values.dev);
  try {
    await deleteExpiredPhotos(prisma);
    if (values.reports) {
      await listReports(prisma);
      return;
    }
    if (report !== undefined) {
      await (values.photo ? showReportPhoto : showReport)(prisma, report);
      return;
    }
    if (close !== undefined && values.note) {
      await closeReport(prisma, close, values.note.trim());
      return;
    }
    if (hold !== undefined) {
      await holdReport(prisma, hold);
      return;
    }
    if (release !== undefined) {
      await releaseReport(prisma, release);
      return;
    }
    if (values.list) {
      await listSuspended(prisma);
      return;
    }
    if (isRemovingRecipe) {
      await removeRecipe(prisma, recipeId, values["with-copies"]);
      return;
    }
    const person = await findPerson(prisma, positionals[0]);
    if (needsReason && values.reason) {
      await suspend(prisma, person, until, values.reason.trim(), values["keep-copies"]);
    } else if (values.lift) {
      await lift(prisma, person);
    } else if (values["remove-photo"]) {
      await removeProfilePhoto(prisma, person);
    } else {
      console.log(`${person.name ?? "No name"}  ${person.email}  ${person.id}\nStatus: ${describe(person.suspension)}`);
      await showSharedRecipes(prisma, person);
      await showReports(prisma, person);
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runModerate(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
