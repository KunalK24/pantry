import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(), updateUser: vi.fn(), updateUsers: vi.fn(), deleteUser: vi.fn(), findApproval: vi.fn(),
  deleteApproval: vi.fn(), findReset: vi.fn(), saveReset: vi.fn(), deleteReset: vi.fn(), deleteSessions: vi.fn(),
  findLinks: vi.fn(), deleteLinks: vi.fn(), deleteIngredients: vi.fn(), sendEmail: vi.fn(), isEmailConfigured: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const client = {
    user: { findUnique: mocks.findUser, update: mocks.updateUser, updateMany: mocks.updateUsers, delete: mocks.deleteUser },
    approvedEmail: { findUnique: mocks.findApproval, deleteMany: mocks.deleteApproval },
    passwordResetToken: { findUnique: mocks.findReset, upsert: mocks.saveReset, deleteMany: mocks.deleteReset },
    session: { deleteMany: mocks.deleteSessions },
    recipeIngredient: { findMany: mocks.findLinks, deleteMany: mocks.deleteLinks },
    ingredient: { deleteMany: mocks.deleteIngredients },
  };
  return { prisma: { ...client, $transaction: (run: (tx: typeof client) => unknown) => run(client) } };
});
vi.mock("@/services/email-service", () => ({ sendEmail: mocks.sendEmail, isEmailConfigured: mocks.isEmailConfigured }));

import {
  canSendPasswordReset,
  changePassword,
  deleteAccount,
  InvalidPasswordResetError,
  resetPassword,
  sendPasswordReset,
} from "@/services/account-service";
import { hashPassword, hashSessionToken, InvalidCredentialsError, verifyPassword } from "@/services/auth-service";

const userId = "user-1";
const email = "cook@example.com";
const token = "r".repeat(43);

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("APP_ORIGIN", "https://pantry.example.com");
  mocks.isEmailConfigured.mockReturnValue(true);
  mocks.findApproval.mockResolvedValue({ email });
  mocks.deleteReset.mockResolvedValue({ count: 1 });
  mocks.updateUsers.mockResolvedValue({ count: 1 });
  mocks.findLinks.mockResolvedValue([]);
});

describe("password reset", () => {
  it("emails a one-hour link and stores only a hash of its token", async () => {
    mocks.findUser.mockResolvedValue({ id: userId });
    await sendPasswordReset(email);
    const message = mocks.sendEmail.mock.calls[0][0];
    const sent = /https:\/\/pantry\.example\.com\/reset-password#([A-Za-z0-9_-]{43})\n/.exec(message.text)?.[1];
    expect(message.to).toBe(email);
    expect(sent).toBeTruthy();
    const stored = mocks.saveReset.mock.calls[0][0].update;
    expect(JSON.stringify(stored)).not.toContain(sent);
    const minutes = (stored.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(59);
    expect(minutes).toBeLessThanOrEqual(60);
  });

  it.each([
    ["there is no account", null, { email }],
    ["the account is not approved", { id: userId }, null],
  ])("sends nothing when %s", async (_, user, approval) => {
    mocks.findUser.mockResolvedValue(user);
    mocks.findApproval.mockResolvedValue(approval);
    await sendPasswordReset(email);
    expect(mocks.saveReset).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it.each(["", "http://pantry.example.com", "https://pantry.example.com/path", "nonsense"])(
    "is unavailable in production when the origin is %j", (origin) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("APP_ORIGIN", origin);
      expect(canSendPasswordReset()).toBe(false);
    },
  );

  it("sets the password, uses up the link, and signs out every device", async () => {
    mocks.findReset.mockResolvedValue({ userId, expiresAt: new Date(Date.now() + 1000), user: { email } });
    await expect(resetPassword({ token, password: "a new password" })).resolves.toEqual({ email });
    const { passwordHash } = mocks.updateUser.mock.calls[0][0].data;
    await expect(verifyPassword("a new password", passwordHash)).resolves.toBe(true);
    expect(mocks.deleteSessions).toHaveBeenCalledWith({ where: { userId } });
  });

  it("rejects unknown, expired, and already used links", async () => {
    const attempt = () => expect(resetPassword({ token, password: "a new password" })).rejects.toBeInstanceOf(InvalidPasswordResetError);
    mocks.findReset.mockResolvedValue(null);
    await attempt();
    mocks.findReset.mockResolvedValue({ userId, expiresAt: new Date(Date.now() - 1), user: { email } });
    await attempt();
    mocks.findReset.mockResolvedValue({ userId, expiresAt: new Date(Date.now() + 1000), user: { email } });
    mocks.deleteReset.mockResolvedValue({ count: 0 });
    await attempt();
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});

describe("changing the password", () => {
  it("keeps this device signed in and signs out the others", async () => {
    mocks.findUser.mockResolvedValue({ email, passwordHash: await hashPassword("current password") });
    await changePassword(userId, "session", { currentPassword: "current password", newPassword: "a new password" });
    const { passwordHash } = mocks.updateUsers.mock.calls[0][0].data;
    await expect(verifyPassword("a new password", passwordHash)).resolves.toBe(true);
    expect(mocks.deleteSessions).toHaveBeenCalledWith({ where: { userId, tokenHash: { not: hashSessionToken("session") } } });
    expect(mocks.deleteReset).toHaveBeenCalledWith({ where: { userId } });
  });

  it("changes nothing when the current password is wrong", async () => {
    mocks.findUser.mockResolvedValue({ email, passwordHash: await hashPassword("current password") });
    await expect(changePassword(userId, "session", { currentPassword: "wrong", newPassword: "a new password" }))
      .rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(mocks.updateUsers).not.toHaveBeenCalled();
    expect(mocks.deleteSessions).not.toHaveBeenCalled();
  });
});

describe("deleting the account", () => {
  it("removes recipe ingredients before the user, then unused ingredients and the approval", async () => {
    mocks.findUser.mockResolvedValue({ email, passwordHash: await hashPassword("current password") });
    mocks.findLinks.mockResolvedValue([{ ingredientId: "rice" }, { ingredientId: "rice" }]);
    await deleteAccount(userId, "current password");
    expect(mocks.deleteLinks).toHaveBeenCalledWith({ where: { recipe: { userId } } });
    expect(mocks.deleteLinks.mock.invocationCallOrder[0]).toBeLessThan(mocks.deleteUser.mock.invocationCallOrder[0]);
    expect(mocks.deleteUser).toHaveBeenCalledWith({ where: { id: userId } });
    expect(mocks.deleteIngredients).toHaveBeenCalledWith({ where: { id: { in: ["rice"] }, recipes: { none: {} } } });
    expect(mocks.deleteApproval).toHaveBeenCalledWith({ where: { email } });
  });

  it("deletes nothing when the password is wrong", async () => {
    mocks.findUser.mockResolvedValue({ email, passwordHash: await hashPassword("current password") });
    await expect(deleteAccount(userId, "wrong")).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(mocks.deleteUser).not.toHaveBeenCalled();
    expect(mocks.deleteLinks).not.toHaveBeenCalled();
  });
});
