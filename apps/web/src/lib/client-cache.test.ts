import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearClientCache, clientFetch, peekClientCache } from "./client-cache";

describe("clientFetch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearClientCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearClientCache();
  });

  it("reuses GET data for two minutes and refreshes it afterward", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ items: ["first"] }))
      .mockResolvedValueOnce(Response.json({ items: ["second"] }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await (await clientFetch("/api/pantry-items")).json()).toEqual({ items: ["first"] });
    vi.advanceTimersByTime(119_000);
    expect(await (await clientFetch("/api/pantry-items")).json()).toEqual({ items: ["first"] });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_001);
    expect(await (await clientFetch("/api/pantry-items")).json()).toEqual({ items: ["second"] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("clears cached data after a successful write", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ items: ["old"] }))
      .mockResolvedValueOnce(Response.json({ items: ["new"] }))
      .mockResolvedValueOnce(Response.json({ items: ["new"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/pantry-items");
    await clientFetch("/api/pantry-items", { method: "POST" });
    expect(peekClientCache("/api/pantry-items", (value): value is object => typeof value === "object" && value !== null)).toBeNull();
    await clientFetch("/api/pantry-items");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not restore a response started before a write", async () => {
    let finishGet: (response: Response) => void = () => {};
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishGet = resolve; }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    const oldGet = clientFetch("/api/recipes");
    await clientFetch("/api/recipes", { method: "POST" });
    finishGet(Response.json({ recipes: ["old"] }));
    await expect(oldGet).rejects.toMatchObject({ name: "AbortError" });
    expect(peekClientCache("/api/recipes", (value): value is object => typeof value === "object" && value !== null)).toBeNull();
  });

  it("keeps data after a failed write and clears it on an unauthorized response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ recipes: ["saved"] }))
      .mockResolvedValueOnce(Response.json({ error: "No change" }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ error: "Signed out" }, { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/recipes");
    await clientFetch("/api/recipes", { method: "POST" });
    expect(await (await clientFetch("/api/recipes")).json()).toEqual({ recipes: ["saved"] });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await clientFetch("/api/auth/me");
    expect(peekClientCache("/api/recipes", (value): value is object => typeof value === "object" && value !== null)).toBeNull();
  });
});
