import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  after: vi.fn(), limit: vi.fn(), clearLimit: vi.fn(), getSessionUser: vi.fn(), canSend: vi.fn(), send: vi.fn(),
  reset: vi.fn(), change: vi.fn(), remove: vi.fn(),
  InvalidCredentialsError: class extends Error {}, InvalidPasswordResetError: class extends Error {},
}));

vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/auth-rate-limit", () => ({ checkAuthRateLimit: mocks.limit, clearSignInLimit: mocks.clearLimit }));
vi.mock("@/services/auth-service", () => ({
  getSessionUser: mocks.getSessionUser,
  InvalidCredentialsError: mocks.InvalidCredentialsError,
  SESSION_MAX_AGE_SECONDS: 60,
}));
vi.mock("@/services/account-service", () => ({
  canSendPasswordReset: mocks.canSend, sendPasswordReset: mocks.send, resetPassword: mocks.reset,
  changePassword: mocks.change, deleteAccount: mocks.remove, InvalidPasswordResetError: mocks.InvalidPasswordResetError,
}));

import { POST as deletePOST } from "@/app/api/account/delete/route";
import { POST as changePOST } from "@/app/api/account/password/route";
import { POST as confirmPOST } from "@/app/api/auth/password-reset/confirm/route";
import { POST as requestPOST } from "@/app/api/auth/password-reset/route";

const token = "a".repeat(43);
const user = { id: "user-1", email: "cook@example.com" };
const origin = "http://localhost:3000";
const bearer = { authorization: `Bearer ${token}` };
const cookie = { cookie: `pantry_session=${token}`, origin };

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/test`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("APP_ORIGIN", "");
  mocks.limit.mockResolvedValue({ status: "allowed" });
  mocks.canSend.mockReturnValue(true);
  mocks.send.mockResolvedValue(undefined);
  mocks.getSessionUser.mockResolvedValue(user);
  mocks.reset.mockResolvedValue({ email: user.email });
});

describe("POST /api/auth/password-reset", () => {
  it("answers before looking up the account", async () => {
    const response = await requestPOST(post({ email: " Cook@Example.com " }));
    expect(response.status).toBe(202);
    expect(mocks.send).not.toHaveBeenCalled();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.send).toHaveBeenCalledWith("cook@example.com");
  });

  it("rejects other origins, bad emails, limits, and missing email setup", async () => {
    expect((await requestPOST(post({ email: user.email }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await requestPOST(post({ email: "nope" }))).status).toBe(400);
    mocks.limit.mockResolvedValueOnce({ status: "limited", retryAfterSeconds: 9 });
    const limited = await requestPOST(post({ email: user.email }));
    expect([limited.status, limited.headers.get("retry-after")]).toEqual([429, "9"]);
    mocks.canSend.mockReturnValue(false);
    expect((await requestPOST(post({ email: user.email }))).status).toBe(503);
    expect(mocks.after).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/password-reset/confirm", () => {
  it("resets the password, clears the cookie, and lifts the sign-in limit", async () => {
    const response = await confirmPOST(post({ token, password: "a new password" }));
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(mocks.clearLimit).toHaveBeenCalledWith(user.email);
  });

  it("explains an expired link", async () => {
    mocks.reset.mockRejectedValue(new mocks.InvalidPasswordResetError());
    const response = await confirmPOST(post({ token, password: "a new password" }));
    expect(response.status).toBe(400);
    expect(mocks.clearLimit).not.toHaveBeenCalled();
  });
});

describe.each([
  ["password", changePOST, { currentPassword: "old password", newPassword: "a new password" }, mocks.change],
  ["delete", deletePOST, { password: "old password" }, mocks.remove],
] as const)("POST /api/account/%s", (_, handler, body, action) => {
  it.each([["mobile", bearer], ["web", cookie]])("works from %s", async (_client, headers) => {
    expect((await handler(post(body, headers))).status).toBe(204);
    expect(action.mock.calls[0][0]).toBe(user.id);
  });

  it("needs a session and a trusted origin", async () => {
    expect((await handler(post(body))).status).toBe(403);
    mocks.getSessionUser.mockResolvedValue(null);
    expect((await handler(post(body, bearer))).status).toBe(401);
    expect((await handler(post(body, { ...cookie, origin: "https://evil.example" }))).status).toBe(403);
    expect(action).not.toHaveBeenCalled();
  });

  it("reports a wrong password without ending the session", async () => {
    action.mockRejectedValue(new mocks.InvalidCredentialsError());
    expect((await handler(post(body, bearer))).status).toBe(403);
  });

  it("stops repeated guesses", async () => {
    mocks.limit.mockResolvedValue({ status: "limited", retryAfterSeconds: 9 });
    expect((await handler(post(body, bearer))).status).toBe(429);
    expect(action).not.toHaveBeenCalled();
  });
});

it("keeps the session that changed the password", async () => {
  await changePOST(post({ currentPassword: "old password", newPassword: "a new password" }, bearer));
  expect(mocks.change.mock.calls[0][1]).toBe(token);
});
