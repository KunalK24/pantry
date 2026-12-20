import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearClientCache, clientFetch, peekClientCache, setClientCacheUser } from "./client-cache";

describe("clientFetch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearClientCache();
    setClientCacheUser("user-1");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearClientCache();
    setClientCacheUser(null);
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

  it("shows stale cached data while refreshing after a successful write", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ items: ["old"] }))
      .mockResolvedValueOnce(Response.json({ items: ["new"] }))
      .mockResolvedValueOnce(Response.json({ items: ["new"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/pantry-items");
    await clientFetch("/api/pantry-items", { method: "POST" });
    expect(peekClientCache("/api/pantry-items", (value): value is object => typeof value === "object" && value !== null)).toEqual({ items: ["old"] });
    await clientFetch("/api/pantry-items");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("refetches a read invalidated by a write before resolving the waiting page", async () => {
    let finishGet: (response: Response) => void = () => {};
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finishGet = resolve; }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ recipes: ["new"] }));
    vi.stubGlobal("fetch", fetchMock);

    const oldGet = clientFetch("/api/recipes");
    await clientFetch("/api/recipes", { method: "POST" });
    finishGet(Response.json({ recipes: ["old"] }));
    expect(await (await oldGet).json()).toEqual({ recipes: ["new"] });
    expect(peekClientCache("/api/recipes", (value): value is object => typeof value === "object" && value !== null)).toEqual({ recipes: ["new"] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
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

  it("keeps unrelated cached data when a pantry item changes", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ recipes: ["saved"] }))
      .mockResolvedValueOnce(Response.json({ items: ["old"] }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ items: ["new"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/recipes");
    await clientFetch("/api/pantry-items");
    await clientFetch("/api/pantry-items/1", { method: "PATCH" });
    expect(await (await clientFetch("/api/recipes")).json()).toEqual({ recipes: ["saved"] });
    expect(await (await clientFetch("/api/pantry-items")).json()).toEqual({ items: ["new"] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("keeps recipe data fresh when an import only returns a draft", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ recipes: ["saved"] }))
      .mockResolvedValueOnce(Response.json({ draft: { name: "Imported" } }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/recipes");
    await clientFetch("/api/recipe-imports", { method: "POST" });
    expect(await (await clientFetch("/api/recipes")).json()).toEqual({ recipes: ["saved"] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never returns a previous user's cached data", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ recipes: ["user-1"] }))
      .mockResolvedValueOnce(Response.json({ recipes: ["user-2"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/recipes");
    setClientCacheUser("user-2");
    expect(peekClientCache("/api/recipes", (value): value is object => typeof value === "object" && value !== null)).toBeNull();
    expect(await (await clientFetch("/api/recipes")).json()).toEqual({ recipes: ["user-2"] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("checks the current user before filling an unscoped cache", async () => {
    setClientCacheUser(null);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ user: { id: "user-1" } }))
      .mockResolvedValueOnce(Response.json({ recipes: ["first"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/recipes");
    expect(peekClientCache("/api/recipes", (value): value is object => typeof value === "object" && value !== null)).toEqual({ recipes: ["first"] });
    await clientFetch("/api/recipes");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
