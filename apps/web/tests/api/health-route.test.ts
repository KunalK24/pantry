import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { queryRaw } = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { GET } from "@/app/api/health/route";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("reports ok when the database answers", async () => {
  queryRaw.mockResolvedValue([{ "?column?": 1 }]);
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

it("reports 503 without details when the database fails", async () => {
  queryRaw.mockRejectedValue(new Error("connection refused"));
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
});

it("reports 503 when the database does not answer", async () => {
  vi.useFakeTimers();
  queryRaw.mockReturnValue(new Promise(() => undefined));
  const pending = GET();
  await vi.advanceTimersByTimeAsync(5_000);
  expect((await pending).status).toBe(503);
});
