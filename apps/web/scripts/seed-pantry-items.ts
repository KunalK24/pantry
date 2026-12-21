import "dotenv/config";

import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";

import { normalizeIngredientName, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { addLocalDays, formatLocalDate } from "@/lib/week";
import { signInSchema } from "@/schemas/auth";
import { hashInvitationToken } from "@/services/auth-service";
import { pantryItems } from "./test-user-fixture";

const scrypt = promisify(scryptCallback);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** Seeding creates approved accounts, so it only ever runs against a database on this machine. */
export function assertLocalDatabase(connectionString: string | undefined) {
  let host: string | undefined;
  try {
    host = connectionString ? new URL(connectionString).hostname.toLowerCase() : undefined;
  } catch {
    host = undefined;
  }
  if (!host || !(LOCAL_HOSTS.has(host) || host.endsWith(".localhost"))) {
    throw new Error("pantry:seed only runs against a local database. Point DATABASE_URL at localhost; no data was changed.");
  }
}

/** A password from PANTRY_SEED_PASSWORD, or a random one shown once. */
function newAccountPassword(): { password: string; generated: boolean } {
  const configured = process.env.PANTRY_SEED_PASSWORD;
  return configured
    ? { password: configured, generated: false }
    : { password: randomBytes(18).toString("base64url"), generated: true };
}

function expirationDate(today: Date, offsetDays?: number): Date | null {
  if (offsetDays === undefined) {
    return null;
  }

  const localDate = addLocalDays(today, offsetDays);
  return new Date(`${formatLocalDate(localDate)}T00:00:00.000Z`);
}

export async function seedPantryItems(args: string[] = process.argv.slice(2)) {
  if (args.length !== 2 || args[0] !== "--email") {
    throw new Error("Usage: pnpm --filter @pantry/web pantry:seed --email user@example.com");
  }

  assertLocalDatabase(process.env.DATABASE_URL);
  const { password, generated } = newAccountPassword();
  const { email } = signInSchema.parse({ email: args[1], password });
  const salt = randomBytes(16).toString("base64url");
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  const passwordHash = `scrypt$${salt}$${derivedKey.toString("base64url")}`;
  const { prisma } = await import("@/lib/prisma");
  const today = new Date();

  try {
    const result = await prisma.$transaction(async (transaction) => {
      let user = await transaction.user.findUnique({ where: { email }, select: { id: true } });
      const created = user === null;

      if (user === null) {
        user = await transaction.user.create({
          data: { email, passwordHash },
          select: { id: true },
        });
      }

      await transaction.approvedEmail.upsert({
        where: { email },
        create: {
          email,
          tokenHash: hashInvitationToken(randomBytes(32).toString("base64url")),
          tokenExpiresAt: new Date(),
          tokenUsedAt: new Date(),
        },
        update: {},
      });

      const seeded = await transaction.pantryItem.createMany({
        data: pantryItems.map((item) => ({
          userId: user.id,
          name: titleCaseIngredientName(item.name),
          normalizedName: normalizeIngredientName(item.name),
          quantity: item.quantity,
          unit: item.unit,
          location: item.location,
          expiresOn: expirationDate(today, item.expirationOffsetDays),
        })),
        skipDuplicates: true,
      });

      return { created, added: seeded.count };
    });

    console.log(`${result.created ? "Created" : "Found"} account ${email}. Added ${result.added} pantry items; skipped ${pantryItems.length - result.added} already present.`);
    if (result.created) {
      console.log(generated
        ? `Sign in to ${email} with the generated password ${password}. It is not stored anywhere else.`
        : `Sign in to ${email} with the password from PANTRY_SEED_PASSWORD.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

const entryPoint = process.argv[1];
if (entryPoint && import.meta.url === pathToFileURL(entryPoint).href) {
  seedPantryItems().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
