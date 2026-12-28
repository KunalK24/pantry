import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { signInSchema } from "@/schemas/auth";

import { connectToDatabase, createProductionSettings } from "./access-database";

const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const USAGE = `Usage:
  pnpm invite person@example.com            Give access and print a sign-up link
  pnpm invite --list                        Show who has access
  pnpm invite --revoke person@example.com   Remove access
  pnpm invite --setup                       Create the production settings file
Add --dev to use the dev database.`;

type Database = Awaited<ReturnType<typeof connectToDatabase>>;

function formatDate(date: Date) {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function parseEmail(value: string) {
  const email = signInSchema.shape.email.safeParse(value);
  if (!email.success) {
    throw new Error(`"${value}" is not a valid email address.`);
  }
  return email.data;
}

async function inviteEmail({ prisma, origin }: Database, email: string) {
  const { hashInvitationToken } = await import("@/services/auth-service");
  const [user, approval] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select: { id: true } }),
    prisma.approvedEmail.findUnique({ where: { email }, select: { email: true } }),
  ]);
  if (user && approval) {
    console.log(`${email} already has an account and access. Nothing changed.`);
    return;
  }

  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const invitation = {
    tokenHash: hashInvitationToken(token),
    tokenExpiresAt: new Date(now.getTime() + INVITATION_LIFETIME_MS),
    // Someone with an account only needs approval, so their link is never usable.
    tokenUsedAt: user ? now : null,
    approvedAt: now,
  };
  await prisma.approvedEmail.upsert({
    where: { email },
    create: { email, ...invitation },
    update: invitation,
    select: { email: true },
  });

  if (user) {
    console.log(`Restored access for ${email}. They can sign in with their existing password.`);
    return;
  }

  const link = new URL("/sign-up", origin);
  link.searchParams.set("invite", token);
  console.log(`Approved ${email}. Send them this link. It works once, until ${formatDate(invitation.tokenExpiresAt)}:`);
  console.log(`\n${link}\n`);
  if (approval) {
    console.log("They were already invited. Any earlier link has stopped working.");
  }
}

async function listAccess({ prisma }: Database) {
  const [approvals, users] = await Promise.all([
    prisma.approvedEmail.findMany({ select: { email: true, tokenExpiresAt: true } }),
    prisma.user.findMany({ select: { email: true, createdAt: true } }),
  ]);
  const approvedEmails = new Set(approvals.map(({ email }) => email));
  const userEmails = new Set(users.map(({ email }) => email));
  const now = new Date();

  const people = [
    ...users.map(({ email, createdAt }) => ({
      email,
      status: approvedEmails.has(email) ? `joined ${formatDate(createdAt)}` : "no access (has an account)",
    })),
    ...approvals.filter(({ email }) => !userEmails.has(email)).map(({ email, tokenExpiresAt }) => ({
      email,
      status: tokenExpiresAt > now
        ? `invited, link works until ${formatDate(tokenExpiresAt)}`
        : `link expired ${formatDate(tokenExpiresAt)}`,
    })),
  ].sort((a, b) => a.email.localeCompare(b.email));

  if (people.length === 0) {
    console.log("Nobody has access yet.");
    return;
  }
  const width = Math.max(...people.map(({ email }) => email.length));
  for (const { email, status } of people) {
    console.log(`${email.padEnd(width)}  ${status}`);
  }
}

async function confirm(question: string) {
  if (!process.stdin.isTTY) {
    throw new Error("Run this in a terminal so you can confirm it. Nothing was changed.");
  }
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await terminal.question(`${question} (y/N) `)).trim());
  } finally {
    terminal.close();
  }
}

async function revokeAccess({ prisma }: Database, email: string) {
  const approval = await prisma.approvedEmail.findUnique({ where: { email }, select: { email: true } });
  if (!approval) {
    console.log(`${email} does not have access. Nothing changed.`);
    return;
  }
  if (!(await confirm(`Remove access for ${email}? Anything they saved is kept.`))) {
    console.log("Nothing changed.");
    return;
  }

  await prisma.$transaction([
    prisma.approvedEmail.deleteMany({ where: { email } }),
    prisma.session.deleteMany({ where: { user: { email } } }),
  ]);
  console.log(`Removed access for ${email}.`);
}

export async function runInvite(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      dev: { type: "boolean", default: false },
      list: { type: "boolean", default: false },
      revoke: { type: "boolean", default: false },
      setup: { type: "boolean", default: false },
    },
  });
  const modes = [values.list, values.revoke, values.setup].filter(Boolean).length;
  const expectedEmails = values.list || values.setup ? 0 : 1;
  if (modes > 1 || positionals.length !== expectedEmails || (values.setup && values.dev)) {
    throw new Error(USAGE);
  }
  if (values.setup) {
    createProductionSettings();
    return;
  }

  const email = values.list ? null : parseEmail(positionals[0]);
  const database = await connectToDatabase(values.dev);
  try {
    if (!email) {
      await listAccess(database);
    } else if (values.revoke) {
      await revokeAccess(database, email);
    } else {
      await inviteEmail(database, email);
    }
  } finally {
    await database.prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runInvite(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
