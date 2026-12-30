import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listStaples: vi.fn(), addStaple: vi.fn(), removeStaple: vi.fn(), requireAuth: vi.fn(),
  StapleLimitError: class StapleLimitError extends Error {},
}));
vi.mock("@/services/staple-service", () => mocks);
vi.mock("@/lib/auth", () => ({ requireAuth: mocks.requireAuth }));

import { DELETE } from "@/app/api/staples/[id]/route";
import { GET, POST } from "@/app/api/staples/route";

const saved = { staples: [{ id: "cm12345678901234567890123", name: "Salt" }], suggestions: ["Olive Oil"] };
const url = "http://localhost/api/staples";
const post = (body: string) => POST(new Request(url, { method: "POST", body }));
const remove = (id: string) => DELETE(new Request(`${url}/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireAuth.mockResolvedValue({ user: { id: "user" }, response: null });
  mocks.listStaples.mockResolvedValue(saved);
  mocks.addStaple.mockResolvedValue(saved);
  mocks.removeStaple.mockResolvedValue(saved);
});

describe("/api/staples", () => {
  it("lists, adds and removes the signed-in person's staples, returning the new list each time", async () => {
    for (const response of [await GET(new Request(url)), await post(JSON.stringify({ name: "  kosher   salt " })), await remove(saved.staples[0].id)]) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(saved);
    }
    expect(mocks.listStaples).toHaveBeenCalledWith("user");
    expect(mocks.addStaple).toHaveBeenCalledWith("user", "kosher salt");
    expect(mocks.removeStaple).toHaveBeenCalledWith("user", saved.staples[0].id);
  });

  it("needs a signed-in person", async () => {
    mocks.requireAuth.mockImplementation(async () => ({ user: null, response: Response.json({ error: "Unauthorized" }, { status: 401 }) }));
    const responses = [await GET(new Request(url)), await post(JSON.stringify({ name: "Salt" })), await remove(saved.staples[0].id)];
    expect(responses.map(({ status }) => status)).toEqual([401, 401, 401]);
    expect(mocks.addStaple).not.toHaveBeenCalled();
    expect(mocks.removeStaple).not.toHaveBeenCalled();
  });

  it.each(["{", "{}", '{"name":"  "}', '{"name":"12"}', JSON.stringify({ name: "a".repeat(101) })])("rejects %s", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(mocks.addStaple).not.toHaveBeenCalled();
  });

  it("rejects an ID that is not one", async () => {
    expect((await remove("salt")).status).toBe(400);
  });

  it("explains the limit and hides unexpected errors", async () => {
    mocks.addStaple.mockRejectedValueOnce(new mocks.StapleLimitError());
    const limited = await post(JSON.stringify({ name: "Salt" }));
    expect(limited.status).toBe(409);
    expect((await limited.json()).error).toContain("up to 100 staples");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.addStaple.mockRejectedValueOnce(new Error("secret"));
    const failed = await post(JSON.stringify({ name: "Salt" }));
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "Internal Server Error" });
  });
});
