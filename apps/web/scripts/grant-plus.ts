import { parseArgs } from "node:util";

import { signInSchema } from "@/schemas/auth";

import { connectToDatabase } from "./access-database";

const USAGE = `Usage:
  pnpm plus person@example.com 2027-04-30   Give free Plus until the end of a date (UTC)
  pnpm plus --revoke person@example.com     End it now
Add --dev to use the dev database.`;

function parseUntil(value: string) {
  const expiresAt = new Date(`${value}T23:59:59.999Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(expiresAt.getTime()) ||
    expiresAt.toISOString().slice(0, 10) !== value) {
    throw new Error("The end date must be a real date written as YYYY-MM-DD.");
  }
  if (expiresAt <= new Date()) {
    throw new Error("The end date must not be in the past. Use --revoke to end access now.");
  }
  return expiresAt;
}

async function run() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      dev: { type: "boolean", default: false },
      revoke: { type: "boolean", default: false },
    },
  });
  const [rawEmail, until] = positionals;
  if (positionals.length !== (values.revoke ? 1 : 2)) {
    throw new Error(USAGE);
  }

  const email = signInSchema.shape.email.safeParse(rawEmail);
  if (!email.success) {
    throw new Error(`"${rawEmail}" is not a valid email address.`);
  }
  const expiresAt = values.revoke ? null : parseUntil(until);
  const { prisma } = await connectToDatabase(values.dev);
  try {
    const user = await prisma.user.findUnique({ where: { email: email.data }, select: { id: true } });
    if (!user) {
      throw new Error(`${email.data} has no account yet. Grant Plus after they sign up.`);
    }

    if (!expiresAt) {
      const { count } = await prisma.plusGrant.deleteMany({ where: { userId: user.id } });
      console.log(count ? `Ended granted Plus access for ${email.data}.` : `${email.data} had no granted Plus access.`);
      return;
    }
    await prisma.plusGrant.upsert({
      where: { userId: user.id },
      create: { userId: user.id, expiresAt },
      update: { expiresAt },
    });
    console.log(`${email.data} has Plus until ${expiresAt.toISOString()}.`);
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
