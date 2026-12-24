import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { plusGrant: { findUnique } } }));

import { importAccessResponse } from "@/lib/import-access";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PLUS_REQUIRED_FOR_IMPORTS", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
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
