import {
  scrypt as scryptCallback,
  timingSafeEqual,
  randomBytes,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";

import type { AccountUser } from "@pantry/shared/account";

import { Prisma } from "@/generated/prisma/client";
import { AccountSuspendedError, isSuspended } from "@/lib/account-suspension";
import { assertContentAllowed } from "@/lib/content-filter";
import { prisma } from "@/lib/prisma";
import { type OpenSignUpInput, type SignInInput, type SignUpInput } from "@/schemas/auth";

const scrypt = promisify(scryptCallback);

const PASSWORD_KEY_LENGTH = 64;
const SESSION_TOKEN_BYTES = 32;
const DUMMY_PASSWORD_HASH =
  "scrypt$dummy-salt$1APtKtunlZ35LvSzrJ5eGZgsxdo8-I5tXSX9kdk615DDcgd4Scev-KPn2J8KVITmyVat2GKQtA0BWNf8ACKG9w";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const userSelect = {
  id: true,
  email: true,
} as const;

export type PublicUser = {
  id: string;
  email: string;
};

export const accountUserSelect = {
  ...userSelect,
  name: true,
  photo: { select: { updatedAt: true } },
} as const satisfies Prisma.UserSelect;

type AccountUserRow = Prisma.UserGetPayload<{ select: typeof accountUserSelect }>;

export function toAccountUser({ id, email, name, photo }: AccountUserRow): AccountUser {
  return { id, email, name, photoVersion: photo ? photo.updatedAt.getTime().toString(36) : null };
}

export type CreatedSession = {
  token: string;
  expiresAt: Date;
};

export class EmailAlreadyRegisteredError extends Error {
  constructor(email: string) {
    super(`Email ${email} is already registered`);
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export class InvalidInvitationError extends Error {
  constructor() {
    super("Invitation is invalid or expired");
    this.name = "InvalidInvitationError";
  }
}

function isKnownPrismaError(error: unknown, code: string) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

export async function hashPassword(
  password: string,
  salt = randomBytes(16).toString("base64url"),
) {
  const derivedKey = (await scrypt(
    password,
    salt,
    PASSWORD_KEY_LENGTH,
  )) as Buffer;

  return `scrypt$${salt}$${derivedKey.toString("base64url")}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, salt, hash] = storedHash.split("$");

  if (algorithm !== "scrypt" || !salt || !hash) {
    return false;
  }

  const expected = Buffer.from(hash, "base64url");
  if (
    expected.length !== PASSWORD_KEY_LENGTH ||
    expected.toString("base64url") !== hash
  ) {
    return false;
  }
  const actual = (await scrypt(password, salt, PASSWORD_KEY_LENGTH)) as Buffer;

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

export function hashInvitationToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

async function createSession(
  userId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<CreatedSession> {
  const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

  await client.session.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
    },
  });

  return {
    token,
    expiresAt,
  };
}

async function createAccount(
  tx: Prisma.TransactionClient,
  { email, name }: Pick<OpenSignUpInput, "email" | "name">,
  passwordHash: string,
) {
  let user: AccountUser;
  try {
    user = toAccountUser(await tx.user.create({
      data: {
        email,
        name,
        passwordHash,
      },
      select: accountUserSelect,
    }));
  } catch (error) {
    if (isKnownPrismaError(error, "P2002")) {
      throw new EmailAlreadyRegisteredError(email);
    }
    throw error;
  }
  const session = await createSession(user.id, tx);

  return { user, session };
}

export async function signUp(input: SignUpInput) {
  await assertContentAllowed([{ kind: "personName", text: input.name }]);
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.approvedEmail.updateMany({
      where: {
        email: input.email,
        tokenHash: hashInvitationToken(input.inviteToken),
        tokenUsedAt: null,
        tokenExpiresAt: { gt: new Date() },
      },
      data: { tokenUsedAt: new Date() },
    });
    if (invitation.count !== 1) {
      throw new InvalidInvitationError();
    }

    return createAccount(tx, input, passwordHash);
  });
}

/**
 * Creates an account without an invitation, for open sign-ups. Sign-in still requires an
 * approved email, so the email is approved here with an already-used token that cannot be redeemed.
 */
export async function signUpWithoutInvitation(input: OpenSignUpInput) {
  await assertContentAllowed([{ kind: "personName", text: input.name }]);
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const now = new Date();
    await tx.approvedEmail.upsert({
      where: { email: input.email },
      create: {
        email: input.email,
        tokenHash: hashInvitationToken(randomBytes(32).toString("base64url")),
        tokenExpiresAt: now,
        tokenUsedAt: now,
      },
      update: { tokenUsedAt: now },
    });

    return createAccount(tx, input, passwordHash);
  });
}

export async function signIn(input: SignInInput) {
  const user = await prisma.user.findUnique({
    where: {
      email: input.email,
    },
    select: {
      ...accountUserSelect,
      passwordHash: true,
      suspension: { select: { until: true } },
    },
  });

  const isPasswordValid = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!user || !isPasswordValid) {
    throw new InvalidCredentialsError();
  }

  const approved = await prisma.approvedEmail.findUnique({
    where: { email: user.email },
    select: { email: true },
  });
  if (!approved) {
    throw new InvalidCredentialsError();
  }

  // Checked after the password, so nobody else can find out that an account is suspended.
  if (isSuspended(user.suspension)) {
    throw new AccountSuspendedError(user.suspension.until);
  }

  const session = await createSession(user.id);

  return {
    user: toAccountUser(user),
    session,
  };
}

export async function getSessionUser(
  token: string,
): Promise<PublicUser | null> {
  // Runs on every request, so the session, account, approval and any suspension are read in one trip to the database.
  const [session] = await prisma.$queryRaw<(PublicUser & {
    expiresAt: Date; isApproved: boolean; hasSuspension: boolean; suspendedUntil: Date | null;
  })[]>`
    SELECT s."expiresAt", u."id", u."email", a."email" IS NOT NULL AS "isApproved",
      x."userId" IS NOT NULL AS "hasSuspension", x."until" AS "suspendedUntil"
    FROM "Session" s
    JOIN "User" u ON u."id" = s."userId"
    LEFT JOIN "ApprovedEmail" a ON a."email" = u."email"
    LEFT JOIN "UserSuspension" x ON x."userId" = u."id"
    WHERE s."tokenHash" = ${hashSessionToken(token)}`;

  if (!session) {
    return null;
  }

  if (session.expiresAt <= new Date()) {
    await prisma.session.deleteMany({
      where: {
        tokenHash: hashSessionToken(token),
      },
    });

    return null;
  }

  const suspension = session.hasSuspension ? { until: session.suspendedUntil } : null;
  return session.isApproved && !isSuspended(suspension) ? { id: session.id, email: session.email } : null;
}

export async function signOut(token: string) {
  await prisma.session.deleteMany({
    where: {
      tokenHash: hashSessionToken(token),
    },
  });
}
