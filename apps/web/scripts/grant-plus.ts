import "dotenv/config";

import { prisma } from "@/lib/prisma";
import { signInSchema } from "@/schemas/auth";

const USAGE = "Usage: pnpm --filter @pantry/web plus:grant --email person@example.com (--until YYYY-MM-DD | --revoke)";

function parseUntil(value: string) {
  const expiresAt = new Date(`${value}T23:59:59.999Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(expiresAt.getTime()) ||
    expiresAt.toISOString().slice(0, 10) !== value) {
    throw new Error("--until must be a real date written as YYYY-MM-DD.");
  }
  if (expiresAt <= new Date()) {
    throw new Error("--until must not be in the past. Use --revoke to end access now.");
  }
  return expiresAt;
}

async function run() {
  const [emailFlag, rawEmail, action, until, ...rest] = process.argv.slice(2);
  const isGrant = action === "--until" && until !== undefined;
  const isRevoke = action === "--revoke" && until === undefined;
  if (emailFlag !== "--email" || !rawEmail || rest.length > 0 || (!isGrant && !isRevoke)) {
    throw new Error(USAGE);
  }

  const email = signInSchema.shape.email.parse(rawEmail);
  const expiresAt = isGrant ? parseUntil(until) : null;
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) {
    throw new Error(`${email} has no account yet. Grant Plus after they sign up.`);
  }

  if (!expiresAt) {
    const { count } = await prisma.plusGrant.deleteMany({ where: { userId: user.id } });
    console.log(count ? `Ended granted Plus access for ${email}.` : `${email} had no granted Plus access.`);
    return;
  }
  await prisma.plusGrant.upsert({
    where: { userId: user.id },
    create: { userId: user.id, expiresAt },
    update: { expiresAt },
  });
  console.log(`${email} has Plus until ${expiresAt.toISOString()}.`);
}

run()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
