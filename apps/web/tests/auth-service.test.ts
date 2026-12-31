import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createSessionMock,
  createUserMock,
  deleteManySessionsMock,
  queryRawMock,
  findUserMock,
  findApprovalMock,
  consumeInvitationMock,
  upsertApprovalMock,
  scryptCallMock,
  transactionMock,
} = vi.hoisted(() => ({
  createSessionMock: vi.fn(),
  createUserMock: vi.fn(),
  deleteManySessionsMock: vi.fn(),
  queryRawMock: vi.fn(),
  findUserMock: vi.fn(),
  findApprovalMock: vi.fn(),
  consumeInvitationMock: vi.fn(),
  upsertApprovalMock: vi.fn(),
  scryptCallMock: vi.fn(),
  transactionMock: vi.fn(),
}));

vi.mock("node:crypto", async (importOriginal) => {
  const crypto = await importOriginal<typeof import("node:crypto")>();
  return {
    ...crypto,
    scrypt: (
      password: string,
      salt: string,
      keyLength: number,
      callback: (error: Error | null, derivedKey: Buffer) => void,
    ) => {
      scryptCallMock(password, salt, keyLength);
      crypto.scrypt(password, salt, keyLength, callback);
    },
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: transactionMock,
    $queryRaw: queryRawMock,
    session: {
      create: createSessionMock,
      deleteMany: deleteManySessionsMock,
    },
    user: {
      create: createUserMock,
      findUnique: findUserMock,
    },
    approvedEmail: {
      findUnique: findApprovalMock,
      updateMany: consumeInvitationMock,
    },
  },
}));

import { Prisma } from "@/generated/prisma/client";
import {
  EmailAlreadyRegisteredError,
  hashInvitationToken,
  hashPassword,
  getSessionUser,
  hashSessionToken,
  InvalidCredentialsError,
  InvalidInvitationError,
  signIn,
  signOut,
  signUp,
  signUpWithoutInvitation,
} from "@/services/auth-service";

const user = {
  id: "cm12345678901234567890123",
  email: "cook@example.com",
};
// What the database returns for an account, and what callers get back.
const storedUser = { ...user, name: "Sam", photo: null };
const accountUser = { ...user, name: "Sam", photoVersion: null };
const accountSelect = { id: true, email: true, name: true, photo: { select: { updatedAt: true } } };
const inviteToken = "a-valid-invitation-token";

function duplicateError() {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "7.10.0",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  consumeInvitationMock.mockResolvedValue({ count: 1 });
  findApprovalMock.mockResolvedValue({ email: user.email });
  transactionMock.mockImplementation((operation) =>
    operation({
      approvedEmail: { updateMany: consumeInvitationMock, upsert: upsertApprovalMock },
      user: { create: createUserMock },
      session: { create: createSessionMock },
    }),
  );
});

describe("signUp", () => {
  it("creates a user with a scrypt password hash and opaque session", async () => {
    createUserMock.mockResolvedValue(storedUser);
    createSessionMock.mockResolvedValue({ id: "session-1" });

    const result = await signUp({
      name: "Sam",
      email: user.email,
      password: "correct horse battery staple",
      inviteToken,
    });

    expect(result.user).toEqual(accountUser);
    expect(result.session.token).toEqual(expect.any(String));
    expect(result.session.expiresAt).toBeInstanceOf(Date);
    expect(createUserMock).toHaveBeenCalledWith({
      data: {
        email: user.email,
        name: "Sam",
        passwordHash: expect.stringMatching(/^scrypt\$/),
      },
      select: accountSelect,
    });
    expect(createUserMock.mock.calls[0][0].data.passwordHash).not.toContain(
      "correct horse battery staple",
    );
    expect(createSessionMock).toHaveBeenCalledWith({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(result.session.token),
        expiresAt: result.session.expiresAt,
      },
    });
    expect(transactionMock).toHaveBeenCalledOnce();
    expect(consumeInvitationMock).toHaveBeenCalledWith({
      where: {
        email: user.email,
        tokenHash: hashInvitationToken(inviteToken),
        tokenUsedAt: null,
        tokenExpiresAt: { gt: expect.any(Date) },
      },
      data: { tokenUsedAt: expect.any(Date) },
    });
  });

  it("rejects an expired, used, or wrong-email invitation before account creation", async () => {
    consumeInvitationMock.mockResolvedValue({ count: 0 });

    await expect(signUp({ name: "Sam", email: user.email, password: "password123", inviteToken }))
      .rejects.toBeInstanceOf(InvalidInvitationError);
    expect(createUserMock).not.toHaveBeenCalled();
    expect(createSessionMock).not.toHaveBeenCalled();
  });

  it("does not accept a single-use invitation twice", async () => {
    consumeInvitationMock
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    createUserMock.mockResolvedValue(storedUser);
    createSessionMock.mockResolvedValue({ id: "session-1" });

    await expect(signUp({ name: "Sam", email: user.email, password: "password123", inviteToken }))
      .resolves.toMatchObject({ user: accountUser });
    await expect(signUp({ name: "Sam", email: user.email, password: "password123", inviteToken }))
      .rejects.toBeInstanceOf(InvalidInvitationError);
    expect(createUserMock).toHaveBeenCalledOnce();
  });

  it("translates duplicate emails to a domain error", async () => {
    createUserMock.mockRejectedValue(duplicateError());

    await expect(
      signUp({
        name: "Sam",
        email: user.email,
        password: "password123",
        inviteToken,
      }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });

  it("propagates session creation failure from the signup transaction", async () => {
    const transactionUserCreate = vi.fn().mockResolvedValue(storedUser);
    let didCommit = false;
    transactionMock.mockImplementation(async (operation) => {
      const result = await operation({
        approvedEmail: { updateMany: consumeInvitationMock },
        user: { create: transactionUserCreate },
        session: { create: createSessionMock },
      });
      didCommit = true;
      return result;
    });
    createSessionMock.mockRejectedValue(new Error("Session write failed"));

    await expect(
      signUp({
        name: "Sam",
        email: user.email,
        password: "password123",
        inviteToken,
      }),
    ).rejects.toThrow("Session write failed");
    expect(transactionMock).toHaveBeenCalledOnce();
    expect(transactionUserCreate).toHaveBeenCalledOnce();
    expect(createUserMock).not.toHaveBeenCalled();
    expect(didCommit).toBe(false);
  });
});

describe("signUpWithoutInvitation", () => {
  it("approves the email with a spent token and creates the account", async () => {
    createUserMock.mockResolvedValue(storedUser);
    createSessionMock.mockResolvedValue({ id: "session-1" });

    const result = await signUpWithoutInvitation({ name: "Sam", email: user.email, password: "password123" });

    expect(result.user).toEqual(accountUser);
    expect(consumeInvitationMock).not.toHaveBeenCalled();
    const upsert = upsertApprovalMock.mock.calls[0][0];
    expect(upsert.where).toEqual({ email: user.email });
    expect(upsert.create.tokenUsedAt).toBeInstanceOf(Date);
    expect(upsert.create.tokenExpiresAt).toEqual(upsert.create.tokenUsedAt);
    expect(upsert.update).toEqual({ tokenUsedAt: expect.any(Date) });
  });

  it("translates duplicate emails to a domain error", async () => {
    createUserMock.mockRejectedValue(duplicateError());

    await expect(signUpWithoutInvitation({ name: "Sam", email: user.email, password: "password123" }))
      .rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });
});

describe("signIn", () => {
  it("verifies credentials and creates a fresh session", async () => {
    createUserMock.mockResolvedValue(storedUser);
    createSessionMock.mockResolvedValue({ id: "session-1" });
    await signUp({
      name: "Sam",
      email: user.email,
      password: "password123",
      inviteToken,
    });
    const passwordHash = createUserMock.mock.calls[0][0].data.passwordHash;

    vi.clearAllMocks();
    findUserMock.mockResolvedValue({
      ...storedUser,
      passwordHash,
      suspension: null,
    });
    createSessionMock.mockResolvedValue({ id: "session-2" });
    findApprovalMock.mockResolvedValue({ email: user.email });

    const result = await signIn({
      email: user.email,
      password: "password123",
    });

    expect(result.user).toEqual(accountUser);
    expect(findUserMock).toHaveBeenCalledWith({
      where: {
        email: user.email,
      },
      select: { ...accountSelect, passwordHash: true, suspension: { select: { until: true } } },
    });
    expect(createSessionMock).toHaveBeenCalledOnce();
  });

  it("tells a suspended person why, but only with the right password", async () => {
    const passwordHash = await hashPassword("password123");
    const attempt = (until: Date | null, password = "password123") => {
      findUserMock.mockResolvedValue({ ...storedUser, passwordHash, suspension: { until } });
      return signIn({ email: user.email, password });
    };

    await expect(attempt(new Date("2999-01-14T12:00:00Z"))).rejects.toThrow("suspended until January 14, 2999");
    await expect(attempt(null)).rejects.toThrow("has been closed");
    await expect(attempt(null, "wrong-password")).rejects.toThrow(InvalidCredentialsError);
    expect(createSessionMock).not.toHaveBeenCalled();

    createSessionMock.mockResolvedValue({ id: "session-3" });
    await expect(attempt(new Date("2020-01-01"))).resolves.toMatchObject({ user: accountUser });
  });

  it("uses a generic error for missing users", async () => {
    findUserMock.mockResolvedValue(null);

    await expect(
      signIn({
        email: user.email,
        password: "password123",
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(createSessionMock).not.toHaveBeenCalled();
    expect(scryptCallMock).toHaveBeenCalledWith(
      "password123",
      "dummy-salt",
      64,
    );
  });

  it("uses a generic error for wrong passwords", async () => {
    createUserMock.mockResolvedValue(storedUser);
    createSessionMock.mockResolvedValue({ id: "session-1" });
    await signUp({
      name: "Sam",
      email: user.email,
      password: "password123",
      inviteToken,
    });
    const passwordHash = createUserMock.mock.calls[0][0].data.passwordHash;

    vi.clearAllMocks();
    findUserMock.mockResolvedValue({
      ...storedUser,
      passwordHash,
      suspension: null,
    });

    await expect(
      signIn({
        email: user.email,
        password: "wrong-password",
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(createSessionMock).not.toHaveBeenCalled();
  });

  it("rejects malformed stored password hashes without creating a session", async () => {
    findUserMock.mockResolvedValue({
      ...storedUser,
      passwordHash: "scrypt$salt$invalid",
    });

    await expect(
      signIn({
        email: user.email,
        password: "password123",
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(createSessionMock).not.toHaveBeenCalled();
  });

  it("rejects correct credentials when approval is missing", async () => {
    createUserMock.mockResolvedValue(storedUser);
    await signUp({ name: "Sam", email: user.email, password: "password123", inviteToken });
    const passwordHash = createUserMock.mock.calls[0][0].data.passwordHash;
    vi.clearAllMocks();
    findUserMock.mockResolvedValue({ ...storedUser, passwordHash });
    findApprovalMock.mockResolvedValue(null);

    await expect(signIn({ email: user.email, password: "password123" }))
      .rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(createSessionMock).not.toHaveBeenCalled();
  });
});

describe("getSessionUser", () => {
  const session = { ...user, expiresAt: new Date(Date.now() + 60_000), isApproved: true, hasSuspension: false, suspendedUntil: null };

  it("returns the public user for an active session token, in one query", async () => {
    queryRawMock.mockResolvedValue([session]);

    await expect(getSessionUser("raw-token")).resolves.toEqual(user);
    expect(queryRawMock).toHaveBeenCalledOnce();
    expect(queryRawMock.mock.calls[0].slice(1)).toEqual([hashSessionToken("raw-token")]);
  });

  it("rejects an unknown token", async () => {
    queryRawMock.mockResolvedValue([]);
    await expect(getSessionUser("raw-token")).resolves.toBeNull();
  });

  it("deletes expired sessions and returns null", async () => {
    queryRawMock.mockResolvedValue([{ ...session, expiresAt: new Date(Date.now() - 60_000) }]);

    await expect(getSessionUser("raw-token")).resolves.toBeNull();
    expect(deleteManySessionsMock).toHaveBeenCalledWith({
      where: {
        tokenHash: hashSessionToken("raw-token"),
      },
    });
  });

  it("rejects a live session after approval is removed", async () => {
    queryRawMock.mockResolvedValue([{ ...session, isApproved: false }]);

    await expect(getSessionUser("raw-token")).resolves.toBeNull();
  });

  it("rejects a live session while suspended or banned, and accepts it once a suspension ends", async () => {
    queryRawMock.mockResolvedValue([{ ...session, hasSuspension: true, suspendedUntil: null }]);
    await expect(getSessionUser("raw-token")).resolves.toBeNull();
    queryRawMock.mockResolvedValue([{ ...session, hasSuspension: true, suspendedUntil: new Date(Date.now() + 60_000) }]);
    await expect(getSessionUser("raw-token")).resolves.toBeNull();
    queryRawMock.mockResolvedValue([{ ...session, hasSuspension: true, suspendedUntil: new Date(Date.now() - 60_000) }]);
    await expect(getSessionUser("raw-token")).resolves.toEqual(user);
  });
});

describe("signOut", () => {
  it("deletes the hashed session token", async () => {
    await signOut("raw-token");

    expect(deleteManySessionsMock).toHaveBeenCalledWith({
      where: {
        tokenHash: hashSessionToken("raw-token"),
      },
    });
  });
});
