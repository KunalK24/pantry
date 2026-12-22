import { createHash } from "node:crypto";
import { isIP } from "node:net";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

type AuthAction =
  | "sign-in"
  | "sign-up"
  | "access-request"
  | "password-reset"
  | "password-reset-confirm"
  | "account-password";

type RateLimitResult =
  | { status: "allowed" }
  | { status: "limited"; retryAfterSeconds: number }
  | { status: "unavailable" };

type BucketCount = { count: number; expiresAt: Date };

// Sign-in has no per-email limit: a stranger could use one to lock the real owner out.
// It is limited per source and slowed per source and email instead (see SIGN_IN_BACKOFF).
const AUTH_RATE_LIMITS = {
  "sign-in": { emailLimit: null, sourceLimit: 60, windowSeconds: 15 * 60 },
  "sign-up": { emailLimit: 5, sourceLimit: 20, windowSeconds: 60 * 60 },
  "password-reset": { emailLimit: 5, sourceLimit: 20, windowSeconds: 60 * 60 },
  "password-reset-confirm": { emailLimit: 10, sourceLimit: 30, windowSeconds: 15 * 60 },
  "account-password": { emailLimit: 10, sourceLimit: 60, windowSeconds: 15 * 60 },
  "access-request": { emailLimit: 3, sourceLimit: 12, windowSeconds: 24 * 60 * 60 },
} as const;

/** After a few free tries from one source for one email, each further try waits twice as long. */
const SIGN_IN_BACKOFF = { freeAttempts: 5, windowSeconds: 60 * 60, maxWaitSeconds: 15 * 60 };

export function signInBackoffSeconds(attempts: number): number {
  const extra = attempts - SIGN_IN_BACKOFF.freeAttempts;
  return extra <= 0 ? 0 : Math.min(2 ** (extra - 1), SIGN_IN_BACKOFF.maxWaitSeconds);
}

function getClientSource(request: Request): string | null {
  if (process.env.NODE_ENV !== "production") {
    return "local";
  }

  const headerName = process.env.AUTH_CLIENT_IP_HEADER;
  if (!headerName) {
    return null;
  }

  try {
    const address = request.headers.get(headerName)?.trim();
    return address && isIP(address) ? address : null;
  } catch {
    return null;
  }
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function hashBucketKey(action: AuthAction, dimension: "email" | "source", value: string) {
  return `${action}:${dimension}:${hash(value)}`;
}

/** Sign-in attempt and wait keys share a prefix per email, so a password reset can clear them all. */
function signInPairKey(kind: "pair" | "wait", email: string, source?: string) {
  const prefix = `sign-in:${kind}:${hash(email.trim().toLowerCase())}:`;
  return source === undefined ? prefix : `${prefix}${hash(source)}`;
}

export async function checkAuthRateLimit(
  action: AuthAction,
  email: string,
  request: Request,
): Promise<RateLimitResult> {
  const source = getClientSource(request);
  if (!source) {
    return { status: "unavailable" };
  }

  const { emailLimit, sourceLimit, windowSeconds } = AUTH_RATE_LIMITS[action];
  const normalizedEmail = email.trim().toLowerCase();

  try {
    const limits = await prisma.$transaction(
      async (tx) => {
        // One database upsert updates each counter atomically at window rollover.
        const incrementBucket = async (key: string, seconds: number) => {
          const buckets = await tx.$queryRaw<BucketCount[]>`
            INSERT INTO "AuthRateLimit" ("key", "count", "expiresAt")
            VALUES (${key}, 1, CURRENT_TIMESTAMP + (${seconds} * INTERVAL '1 second'))
            ON CONFLICT ("key") DO UPDATE SET
              "count" = CASE
                WHEN "AuthRateLimit"."expiresAt" <= CURRENT_TIMESTAMP THEN 1
                ELSE "AuthRateLimit"."count" + 1
              END,
              "expiresAt" = CASE
                WHEN "AuthRateLimit"."expiresAt" <= CURRENT_TIMESTAMP
                  THEN CURRENT_TIMESTAMP + (${seconds} * INTERVAL '1 second')
                ELSE "AuthRateLimit"."expiresAt"
              END
            RETURNING "count", "expiresAt"
          `;
          if (!buckets[0]) {
            throw new Error("Auth rate limit bucket was not returned");
          }
          return buckets[0];
        };

        const limitedUntil: Date[] = [];
        const sourceBucket = await incrementBucket(hashBucketKey(action, "source", source), windowSeconds);
        if (sourceBucket.count > sourceLimit) {
          limitedUntil.push(sourceBucket.expiresAt);
        }

        if (emailLimit !== null) {
          const emailBucket = await incrementBucket(hashBucketKey(action, "email", normalizedEmail), windowSeconds);
          if (emailBucket.count > emailLimit) {
            limitedUntil.push(emailBucket.expiresAt);
          }
          return limitedUntil;
        }

        // Sign-in: refuse a try that comes before this source's wait for this email is over.
        const waitKey = signInPairKey("wait", normalizedEmail, source);
        const waits = await tx.$queryRaw<{ expiresAt: Date }[]>`
          SELECT "expiresAt" FROM "AuthRateLimit"
          WHERE "key" = ${waitKey} AND "expiresAt" > CURRENT_TIMESTAMP
        `;
        if (waits[0]) {
          limitedUntil.push(waits[0].expiresAt);
          return limitedUntil;
        }
        const pair = await incrementBucket(
          signInPairKey("pair", normalizedEmail, source),
          SIGN_IN_BACKOFF.windowSeconds,
        );
        const waitSeconds = signInBackoffSeconds(pair.count);
        if (waitSeconds > 0) {
          await tx.$executeRaw`
            INSERT INTO "AuthRateLimit" ("key", "count", "expiresAt")
            VALUES (${waitKey}, 1, CURRENT_TIMESTAMP + (${waitSeconds} * INTERVAL '1 second'))
            ON CONFLICT ("key") DO UPDATE SET
              "count" = 1,
              "expiresAt" = CURRENT_TIMESTAMP + (${waitSeconds} * INTERVAL '1 second')
          `;
        }
        return limitedUntil;
      },
      { timeout: 5000 },
    );

    if (Math.random() < 0.01) {
      try {
        // Small opportunistic batches prevent unused email buckets accumulating.
        await prisma.$executeRaw`
          DELETE FROM "AuthRateLimit"
          WHERE "key" IN (
            SELECT "key" FROM "AuthRateLimit"
            WHERE "expiresAt" < CURRENT_TIMESTAMP
            ORDER BY "expiresAt"
            LIMIT 100
          )
        `;
      } catch (error) {
        logger.error("auth_rate_limit.cleanup_failed", error);
      }
    }

    if (limits.length > 0) {
      const retryAt = Math.max(...limits.map((date) => date.getTime()));
      return {
        status: "limited",
        retryAfterSeconds: Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)),
      };
    }

    return { status: "allowed" };
  } catch (error) {
    logger.error("auth_rate_limit.unavailable", error);
    return { status: "unavailable" };
  }
}

/**
 * Clears sign-in slowdowns for an email. With a request, only that source's are cleared,
 * after it signs in; without one, all of them, after a password reset.
 */
export async function clearSignInLimit(email: string, request?: Request) {
  const source = request ? getClientSource(request) : undefined;
  if (source === null) {
    return;
  }
  try {
    await prisma.authRateLimit.deleteMany({
      where: source === undefined
        ? {
          OR: [
            { key: { startsWith: signInPairKey("pair", email) } },
            { key: { startsWith: signInPairKey("wait", email) } },
          ],
        }
        : { key: { in: [signInPairKey("pair", email, source), signInPairKey("wait", email, source)] } },
    });
  } catch (error) {
    logger.error("auth_rate_limit.clear_failed", error);
  }
}
