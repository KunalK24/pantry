import { beforeEach, describe, expect, it, vi } from "vitest";

const { executeRawMock, queryRawMock, txExecuteRawMock, transactionMock, deleteManyMock } = vi.hoisted(() => ({
  executeRawMock: vi.fn(),
  queryRawMock: vi.fn(),
  txExecuteRawMock: vi.fn(),
  transactionMock: vi.fn(),
  deleteManyMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $executeRaw: executeRawMock,
    $transaction: transactionMock,
    authRateLimit: { deleteMany: deleteManyMock },
  },
}));

import { checkAuthRateLimit, clearSignInLimit, signInBackoffSeconds } from "@/lib/auth-rate-limit";

const isWaitLookup = (call: unknown[]) => (call[0] as string[]).join(" ").includes('SELECT "expiresAt"');
const bucketCalls = () => queryRawMock.mock.calls.filter((call) => !isWaitLookup(call));

function authRequest(headers?: HeadersInit) {
  return new Request("https://pantry.example.com/api/auth/sign-in", {
    headers,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("AUTH_CLIENT_IP_HEADER", "");
  vi.spyOn(Math, "random").mockReturnValue(1);
  transactionMock.mockImplementation((operation) =>
    operation({ $queryRaw: queryRawMock, $executeRaw: txExecuteRawMock }),
  );
  queryRawMock.mockImplementation(async (strings: string[]) => strings.join(" ").includes('SELECT "expiresAt"')
    ? []
    : [{ count: 1, expiresAt: new Date(Date.now() + 900_000) }]);
  executeRawMock.mockResolvedValue(0);
  txExecuteRawMock.mockResolvedValue(1);
  deleteManyMock.mockResolvedValue({ count: 0 });
});

describe("auth rate limiting", () => {
  it("updates normalized hashed source and email buckets in one transaction", async () => {
    await expect(
      checkAuthRateLimit("sign-up", " Cook@Example.COM ", authRequest()),
    ).resolves.toEqual({ status: "allowed" });

    expect(transactionMock).toHaveBeenCalledOnce();
    expect(queryRawMock).toHaveBeenCalledTimes(2);
    const [sourceCall, emailCall] = queryRawMock.mock.calls;
    expect(sourceCall[1]).toMatch(/^sign-up:source:[a-f0-9]{64}$/);
    expect(emailCall[1]).toMatch(/^sign-up:email:[a-f0-9]{64}$/);
    expect(emailCall[2]).toBe(3600);
    expect(emailCall[3]).toBe(3600);
    expect(emailCall[0].join(" ")).toContain("ON CONFLICT");
    expect(emailCall[0].join(" ")).toContain("RETURNING");

    await checkAuthRateLimit("sign-up", "cook@example.com", authRequest());
    expect(queryRawMock.mock.calls[3][1]).toBe(emailCall[1]);
  });

  it("never limits sign-in by email alone, so a stranger cannot lock out the owner", async () => {
    await checkAuthRateLimit("sign-in", "cook@example.com", authRequest());
    const keys = bucketCalls().map((call) => call[1] as string);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^sign-in:source:[a-f0-9]{64}$/);
    expect(keys[1]).toMatch(/^sign-in:pair:[a-f0-9]{64}:[a-f0-9]{64}$/);
    expect(keys.some((key) => key.startsWith("sign-in:email:"))).toBe(false);
  });

  it("slows repeated sign-in tries from one source with a doubling wait", async () => {
    queryRawMock.mockImplementation(async (strings: string[]) => {
      if (strings.join(" ").includes('SELECT "expiresAt"')) {
        return [];
      }
      return [{ count: 8, expiresAt: new Date(Date.now() + 3_600_000) }];
    });

    await expect(checkAuthRateLimit("sign-in", "cook@example.com", authRequest()))
      .resolves.toEqual({ status: "allowed" });

    expect(txExecuteRawMock).toHaveBeenCalledOnce();
    const [strings, waitKey, seconds] = txExecuteRawMock.mock.calls[0];
    expect(strings.join(" ")).toContain("ON CONFLICT");
    expect(waitKey).toMatch(/^sign-in:wait:[a-f0-9]{64}:[a-f0-9]{64}$/);
    expect(seconds).toBe(4);
  });

  it("refuses a sign-in try during its wait without counting it", async () => {
    const waitUntil = new Date(Date.now() + 30_000);
    queryRawMock.mockImplementation(async (strings: string[]) => strings.join(" ").includes('SELECT "expiresAt"')
      ? [{ expiresAt: waitUntil }]
      : [{ count: 1, expiresAt: new Date(Date.now() + 900_000) }]);

    await expect(checkAuthRateLimit("sign-in", "cook@example.com", authRequest()))
      .resolves.toEqual({ status: "limited", retryAfterSeconds: 30 });
    expect(bucketCalls().map((call) => call[1])).toEqual([expect.stringMatching(/^sign-in:source:/)]);
    expect(txExecuteRawMock).not.toHaveBeenCalled();
  });

  it("keeps each source's sign-in slowdown separate for the same email", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_CLIENT_IP_HEADER", "x-trusted-client-ip");
    await checkAuthRateLimit("sign-in", "cook@example.com", authRequest({ "x-trusted-client-ip": "203.0.113.10" }));
    await checkAuthRateLimit("sign-in", "cook@example.com", authRequest({ "x-trusted-client-ip": "198.51.100.7" }));

    const pairKeys = bucketCalls().map((call) => call[1] as string).filter((key) => key.startsWith("sign-in:pair:"));
    expect(pairKeys).toHaveLength(2);
    expect(pairKeys[0]).not.toBe(pairKeys[1]);
    expect(pairKeys[0].split(":")[2]).toBe(pairKeys[1].split(":")[2]);
  });

  it("still limits one source across many emails", async () => {
    queryRawMock.mockImplementation(async (strings: string[], key: string) => {
      if (strings.join(" ").includes('SELECT "expiresAt"')) {
        return [];
      }
      return [{ count: key.startsWith("sign-in:source:") ? 61 : 1, expiresAt: new Date(Date.now() + 600_000) }];
    });
    await expect(checkAuthRateLimit("sign-in", "someone-else@example.com", authRequest()))
      .resolves.toEqual({ status: "limited", retryAfterSeconds: 600 });
  });

  it.each([[1, 0], [5, 0], [6, 1], [7, 2], [10, 16], [20, 900], [200, 900]])(
    "waits after %i tries for %i seconds",
    (attempts, seconds) => {
      expect(signInBackoffSeconds(attempts)).toBe(seconds);
    },
  );

  it("clears only the signing-in source's slowdown after a successful sign-in", async () => {
    await clearSignInLimit("Cook@Example.com", authRequest());
    const where = deleteManyMock.mock.calls[0][0].where;
    expect(where.key.in).toEqual([
      expect.stringMatching(/^sign-in:pair:[a-f0-9]{64}:[a-f0-9]{64}$/),
      expect.stringMatching(/^sign-in:wait:[a-f0-9]{64}:[a-f0-9]{64}$/),
    ]);
  });

  it("clears every source's slowdown for an email after a password reset", async () => {
    await clearSignInLimit("cook@example.com");
    const where = deleteManyMock.mock.calls[0][0].where;
    expect(where.OR).toEqual([
      { key: { startsWith: expect.stringMatching(/^sign-in:pair:[a-f0-9]{64}:$/) } },
      { key: { startsWith: expect.stringMatching(/^sign-in:wait:[a-f0-9]{64}:$/) } },
    ]);
  });

  it("uses only the configured single trusted IP in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_CLIENT_IP_HEADER", "x-trusted-client-ip");

    await checkAuthRateLimit(
      "sign-in",
      "cook@example.com",
      authRequest({
        "x-trusted-client-ip": "203.0.113.10",
        "x-forwarded-for": "198.51.100.1",
      }),
    );
    await checkAuthRateLimit(
      "sign-in",
      "cook@example.com",
      authRequest({
        "x-trusted-client-ip": "203.0.113.10",
        "x-forwarded-for": "198.51.100.2",
      }),
    );
    await checkAuthRateLimit(
      "sign-in",
      "cook@example.com",
      authRequest({ "x-trusted-client-ip": "203.0.113.11" }),
    );

    const sourceKeys = bucketCalls().map((call) => call[1] as string).filter((key) => key.startsWith("sign-in:source:"));
    expect(sourceKeys[0]).toBe(sourceKeys[1]);
    expect(sourceKeys[0]).not.toBe(sourceKeys[2]);
  });

  it("fails closed without one valid trusted production IP", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const missingConfig = await checkAuthRateLimit(
      "sign-in", "cook@example.com", authRequest(),
    );
    vi.stubEnv("AUTH_CLIENT_IP_HEADER", "x-trusted-client-ip");
    const missingHeader = await checkAuthRateLimit(
      "sign-in", "cook@example.com", authRequest(),
    );
    const multipleIps = await checkAuthRateLimit(
      "sign-in", "cook@example.com",
      authRequest({ "x-trusted-client-ip": "203.0.113.10, 198.51.100.1" }),
    );
    const invalidIp = await checkAuthRateLimit(
      "sign-in", "cook@example.com",
      authRequest({ "x-trusted-client-ip": "not-an-ip" }),
    );

    expect([missingConfig, missingHeader, multipleIps, invalidIp]).toEqual(
      Array.from({ length: 4 }, () => ({ status: "unavailable" })),
    );
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("returns the longer Retry-After when both signup buckets exceed limits", async () => {
    const now = Date.now();
    queryRawMock
      .mockResolvedValueOnce([{ count: 21, expiresAt: new Date(now + 180_000) }])
      .mockResolvedValueOnce([{ count: 6, expiresAt: new Date(now + 120_000) }]);

    await expect(
      checkAuthRateLimit("sign-up", "cook@example.com", authRequest()),
    ).resolves.toEqual({ status: "limited", retryAfterSeconds: 180 });
    expect(queryRawMock.mock.calls[0][2]).toBe(3600);
  });

  it("limits repeated access requests by email within a day", async () => {
    queryRawMock
      .mockResolvedValueOnce([{ count: 4, expiresAt: new Date(Date.now() + 60_000) }])
      .mockResolvedValueOnce([{ count: 4, expiresAt: new Date(Date.now() + 60_000) }]);
    await expect(
      checkAuthRateLimit("access-request", "cook@example.com", authRequest()),
    ).resolves.toMatchObject({ status: "limited" });
    expect(queryRawMock.mock.calls[0][2]).toBe(86_400);
  });

  it("fails closed when the database is unavailable", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    transactionMock.mockRejectedValue(new Error("database unavailable"));

    await expect(
      checkAuthRateLimit("sign-in", "cook@example.com", authRequest()),
    ).resolves.toEqual({ status: "unavailable" });
    consoleError.mockRestore();
  });

  it("occasionally removes at most 100 expired buckets", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    await expect(
      checkAuthRateLimit("sign-in", "cook@example.com", authRequest()),
    ).resolves.toEqual({ status: "allowed" });

    expect(executeRawMock).toHaveBeenCalledOnce();
    expect(executeRawMock.mock.calls[0][0].join(" ")).toContain("LIMIT 100");
  });
});
