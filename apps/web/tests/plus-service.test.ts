import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, aggregate } = vi.hoisted(() => ({ findUnique: vi.fn(), aggregate: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { plusGrant: { findUnique }, aiUsage: { aggregate } } }));

import { importAccessResponse } from "@/lib/import-access";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PLUS_REQUIRED_FOR_IMPORTS", "true");
  vi.stubEnv("AI_MONTHLY_LIMIT_USD", "");
  aggregate.mockResolvedValue({ _sum: { costMicros: null } });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("importAccessResponse", () => {
  it.each(["", "false"])("lets everyone import, without a query, when the switch is %j", async (value) => {
    vi.stubEnv("PLUS_REQUIRED_FOR_IMPORTS", value);
    expect(await importAccessResponse("user-1")).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("allows an account with a current grant", async () => {
    findUnique.mockResolvedValue({ expiresAt: new Date(Date.now() + 60_000) });
    expect(await importAccessResponse("user-1")).toBeNull();
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "user-1" } }));
  });

  it.each([null, { expiresAt: new Date(Date.now() - 1) }])("refuses an account whose grant is %j", async (grant) => {
    findUnique.mockResolvedValue(grant);
    const response = await importAccessResponse("user-1");
    expect(response?.status).toBe(403);
    expect(await response?.json()).toMatchObject({ code: "PLUS_REQUIRED" });
  });

  it("fails closed when the check cannot run", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    findUnique.mockRejectedValue(new Error("offline"));
    expect((await importAccessResponse("user-1"))?.status).toBe(503);
  });
});

describe("monthly import limit", () => {
  beforeEach(() => {
    vi.stubEnv("PLUS_REQUIRED_FOR_IMPORTS", "");
    vi.useFakeTimers({ now: new Date("2026-12-31T23:00:00Z") });
  });

  it("allows an account just under the default limit, counting only this month", async () => {
    aggregate.mockResolvedValue({ _sum: { costMicros: 1_499_999 } });
    expect(await importAccessResponse("user-1")).toBeNull();
    expect(aggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user-1", month: new Date("2026-12-01T00:00:00Z") },
    }));
  });

  it("refuses an account at the limit and says when it can import again", async () => {
    aggregate.mockResolvedValue({ _sum: { costMicros: 1_500_000 } });
    const response = await importAccessResponse("user-1");
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("3600");
    expect(await response?.json()).toEqual({ code: "MONTHLY_IMPORT_LIMIT", error: expect.stringContaining("January 1") });
  });

  it("follows the configured limit", async () => {
    vi.stubEnv("AI_MONTHLY_LIMIT_USD", "0.25");
    aggregate.mockResolvedValue({ _sum: { costMicros: 250_000 } });
    expect((await importAccessResponse("user-1"))?.status).toBe(429);
  });

  it("fails closed when the limit is invalid or cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("AI_MONTHLY_LIMIT_USD", "lots");
    expect((await importAccessResponse("user-1"))?.status).toBe(503);
    vi.stubEnv("AI_MONTHLY_LIMIT_USD", "");
    aggregate.mockRejectedValue(new Error("offline"));
    expect((await importAccessResponse("user-1"))?.status).toBe(503);
  });
});
