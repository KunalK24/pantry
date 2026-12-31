import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInMock, signUpMock, signUpWithoutInvitationMock, signOutMock, checkAuthRateLimitMock, InvalidCredentialsErrorMock, EmailAlreadyRegisteredErrorMock, InvalidInvitationErrorMock } = vi.hoisted(() => {
  class InvalidCredentialsErrorMock extends Error {}
  class EmailAlreadyRegisteredErrorMock extends Error {}
  class InvalidInvitationErrorMock extends Error {}
  return {
    signInMock: vi.fn(),
    signUpMock: vi.fn(),
    signUpWithoutInvitationMock: vi.fn(),
    signOutMock: vi.fn(),
    checkAuthRateLimitMock: vi.fn(),
    InvalidCredentialsErrorMock,
    EmailAlreadyRegisteredErrorMock,
    InvalidInvitationErrorMock,
  };
});

vi.mock("@/services/auth-service", () => ({
  signIn: signInMock,
  signUp: signUpMock,
  signUpWithoutInvitation: signUpWithoutInvitationMock,
  signOut: signOutMock,
  getSessionUser: vi.fn(),
  InvalidCredentialsError: InvalidCredentialsErrorMock,
  EmailAlreadyRegisteredError: EmailAlreadyRegisteredErrorMock,
  InvalidInvitationError: InvalidInvitationErrorMock,
  SESSION_MAX_AGE_SECONDS: 60 * 60 * 24 * 30,
}));
vi.mock("@/lib/auth-rate-limit", () => ({
  checkAuthRateLimit: checkAuthRateLimitMock,
  clearSignInLimit: vi.fn(),
}));

import { AccountSuspendedError } from "@/lib/account-suspension";
import { POST as signInPOST } from "@/app/api/mobile/auth/sign-in/route";
import { POST as signUpPOST } from "@/app/api/mobile/auth/sign-up/route";
import { POST as signOutPOST } from "@/app/api/mobile/auth/sign-out/route";

const bearerToken = "a".repeat(43);
const inviteToken = "b".repeat(43);
const user = { id: "cm12345678901234567890123", email: "cook@example.com", name: "Sam", photoVersion: null };
const session = { token: bearerToken, expiresAt: new Date("2026-12-24T00:00:00.000Z") };

function jsonRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/mobile/auth/sign-in", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("APP_ORIGIN", "");
  checkAuthRateLimitMock.mockResolvedValue({ status: "allowed" });
  signInMock.mockResolvedValue({ user, session });
  signUpMock.mockResolvedValue({ user, session });
});

describe("POST /api/mobile/auth/sign-up", () => {
  it("creates an account and returns an uncached bearer session without a cookie", async () => {
    const response = await signUpPOST(jsonRequest({ name: " Sam ", email: " Cook@Example.COM ", password: "password123", inviteToken }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    await expect(response.json()).resolves.toEqual({
      user, token: bearerToken, expiresAt: "2026-12-24T00:00:00.000Z",
    });
    expect(signUpMock).toHaveBeenCalledWith({ name: "Sam", email: user.email, password: "password123", inviteToken });
    expect(checkAuthRateLimitMock).toHaveBeenCalledWith("sign-up", user.email, expect.any(Request));
  });

  it("rejects hostile origins and invalid requests before creating an account", async () => {
    const hostile = await signUpPOST(jsonRequest(
      { name: "Sam", email: user.email, password: "password123", inviteToken }, { origin: "https://evil.example" },
    ));
    expect(hostile.status).toBe(403);
    const missingInvitation = await signUpPOST(jsonRequest({ name: "Sam", email: user.email, password: "password123" }));
    expect(missingInvitation.status).toBe(403);
    expect(await missingInvitation.json()).toMatchObject({ code: "INVITATION_REQUIRED" });
    const invalid = await signUpPOST(jsonRequest({ email: "bad", password: "short" }));
    expect(invalid.status).toBe(400);
    const nameless = await signUpPOST(jsonRequest({ email: user.email, password: "password123", inviteToken }));
    expect(nameless.status).toBe(400);
    const missingType = await signUpPOST(new Request("http://localhost:3000/api/mobile/auth/sign-up", {
      method: "POST", body: "{}",
    }));
    expect(missingType.status).toBe(415);
    expect(signUpMock).not.toHaveBeenCalled();
    expect(signUpWithoutInvitationMock).not.toHaveBeenCalled();
  });

  it("creates an account without an invitation only when open sign-ups are on", async () => {
    vi.stubEnv("MOBILE_OPEN_SIGNUPS", "true");
    signUpWithoutInvitationMock.mockResolvedValueOnce({ user, session });
    const response = await signUpPOST(jsonRequest({ name: " Sam ", email: " Cook@Example.COM ", password: "password123" }));

    expect(response.status).toBe(201);
    expect(signUpWithoutInvitationMock).toHaveBeenCalledWith({ name: "Sam", email: user.email, password: "password123" });
    expect(signUpMock).not.toHaveBeenCalled();

    // An invitation still goes through the invitation check.
    await signUpPOST(jsonRequest({ name: "Sam", email: user.email, password: "password123", inviteToken }));
    expect(signUpMock).toHaveBeenCalledWith({ name: "Sam", email: user.email, password: "password123", inviteToken });
  });

  it("reports duplicate accounts and rate limiting", async () => {
    signUpMock.mockRejectedValueOnce(new EmailAlreadyRegisteredErrorMock());
    const duplicate = await signUpPOST(jsonRequest({ name: "Sam", email: user.email, password: "password123", inviteToken }));
    expect(duplicate.status).toBe(409);
    await expect(duplicate.json()).resolves.toEqual({ error: "Email already registered" });
    checkAuthRateLimitMock.mockResolvedValueOnce({ status: "limited", retryAfterSeconds: 42 });
    const limited = await signUpPOST(jsonRequest({ name: "Sam", email: user.email, password: "password123", inviteToken }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("42");
    expect(signUpMock).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid or expired invitation without creating a session", async () => {
    signUpMock.mockRejectedValueOnce(new InvalidInvitationErrorMock());
    const response = await signUpPOST(jsonRequest({ name: "Sam", email: user.email, password: "password123", inviteToken }));
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ error: "Invitation is invalid or expired" });
  });
});

describe("POST /api/mobile/auth/sign-in", () => {
  it("normalizes credentials and returns an uncached bearer session without a cookie", async () => {
    const response = await signInPOST(jsonRequest({
      email: " Cook@Example.COM ",
      password: "password123",
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    await expect(response.json()).resolves.toEqual({
      user,
      token: bearerToken,
      expiresAt: "2026-12-24T00:00:00.000Z",
    });
    expect(signInMock).toHaveBeenCalledWith({ email: user.email, password: "password123" });
    expect(checkAuthRateLimitMock).toHaveBeenCalledWith("sign-in", user.email, expect.any(Request));
  });

  it("rejects a hostile Origin before credential processing", async () => {
    const response = await signInPOST(jsonRequest(
      { email: user.email, password: "password123" },
      { origin: "https://evil.example" },
    ));
    expect(response.status).toBe(403);
    expect(checkAuthRateLimitMock).not.toHaveBeenCalled();
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("requires JSON and rejects malformed, invalid, and oversized bodies", async () => {
    const missingType = await signInPOST(new Request("http://localhost:3000/api/mobile/auth/sign-in", {
      method: "POST", body: "{}",
    }));
    expect(missingType.status).toBe(415);

    const malformed = await signInPOST(new Request("http://localhost:3000/api/mobile/auth/sign-in", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{",
    }));
    expect(malformed.status).toBe(400);

    const invalid = await signInPOST(jsonRequest({ email: "bad", password: "short" }));
    expect(invalid.status).toBe(400);

    const oversized = await signInPOST(jsonRequest({
      email: user.email,
      password: "x".repeat(8192),
    }));
    expect(oversized.status).toBe(413);
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("shows a suspended person why they cannot sign in", async () => {
    signInMock.mockRejectedValueOnce(new AccountSuspendedError(null));
    const response = await signInPOST(jsonRequest({ email: user.email, password: "password123" }));
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: expect.stringContaining("has been closed"), code: "ACCOUNT_SUSPENDED" });
  });

  it("returns generic invalid credentials and rate-limit errors", async () => {
    signInMock.mockRejectedValueOnce(new InvalidCredentialsErrorMock());
    const invalid = await signInPOST(jsonRequest({ email: user.email, password: "password123" }));
    expect(invalid.status).toBe(401);
    await expect(invalid.json()).resolves.toEqual({ error: "Invalid email or password" });

    checkAuthRateLimitMock.mockResolvedValueOnce({ status: "limited", retryAfterSeconds: 42 });
    const limited = await signInPOST(jsonRequest({ email: user.email, password: "password123" }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("42");

    checkAuthRateLimitMock.mockResolvedValueOnce({ status: "unavailable" });
    const unavailable = await signInPOST(jsonRequest({ email: user.email, password: "password123" }));
    expect(unavailable.status).toBe(503);
    expect(signInMock).toHaveBeenCalledTimes(1);
  });

  it("requires HTTPS APP_ORIGIN in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ORIGIN", "http://pantry.example.com");
    const response = await signInPOST(jsonRequest({ email: user.email, password: "password123" }));
    expect(response.status).toBe(503);
    expect(signInMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/mobile/auth/sign-out", () => {
  it("revokes a bearer session without returning a cookie", async () => {
    const request = new Request("http://localhost:3000/api/mobile/auth/sign-out", {
      method: "POST", headers: { authorization: `Bearer ${bearerToken}` },
    });
    const response = await signOutPOST(request);
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("");
    expect(signOutMock).toHaveBeenCalledWith(bearerToken);
  });

  it("rejects missing, malformed, and mixed credentials", async () => {
    const credentialHeaders: HeadersInit[] = [
      {},
      { authorization: "Bearer short" },
      { authorization: `Bearer ${bearerToken}`, cookie: "pantry_session=cookie-token" },
    ];
    for (const headers of credentialHeaders) {
      const response = await signOutPOST(new Request("http://localhost:3000/api/mobile/auth/sign-out", {
        method: "POST", headers,
      }));
      expect(response.status).toBe(401);
    }
    expect(signOutMock).not.toHaveBeenCalled();
  });

  it("rejects a hostile Origin before revoking", async () => {
    const response = await signOutPOST(new Request("http://localhost:3000/api/mobile/auth/sign-out", {
      method: "POST", headers: { authorization: `Bearer ${bearerToken}`, origin: "https://evil.example" },
    }));
    expect(response.status).toBe(403);
    expect(signOutMock).not.toHaveBeenCalled();
  });
});
