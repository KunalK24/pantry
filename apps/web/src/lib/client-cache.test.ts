import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearClientCache, clientFetch, onReturn, peekClientCache, rememberClientCache, setClientCacheUser } from "./client-cache";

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

  it("fetches again after coming back to the tab, showing the old copy meanwhile", async () => {
    const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const browser = new EventTarget();
    vi.stubGlobal("window", browser);
    vi.stubGlobal("document", page);
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const listener = vi.fn();
    const stop = onReturn(listener);
    await clientFetch("/api/home?date=2026-12-31");

    page.visibilityState = "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
    expect(listener).not.toHaveBeenCalled();

    // Browsers send both events for one return.
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    browser.dispatchEvent(new Event("focus"));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(peekClientCache("/api/home?date=2026-12-31", (value): value is object => typeof value === "object")).toEqual({ items: [] });
    await clientFetch("/api/home?date=2026-12-31");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    stop();
    vi.advanceTimersByTime(2000);
    browser.dispatchEvent(new Event("focus"));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops showing cached data that a successful write made wrong", async () => {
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

  it("holds Home until a plan that is still saving is done", async () => {
    vi.useRealTimers();
    const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
    const homePath = "/api/home?date=2026-12-29";
    let finishSave = () => {};
    let meals = ["Tacos"];
    vi.stubGlobal("fetch", vi.fn(async (_input: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        await new Promise<void>((resolve) => { finishSave = resolve; });
        meals = [];
      }
      return Response.json({ meals });
    }));

    await clientFetch(homePath);
    const saving = clientFetch("/api/weekly-plans/2026-12-28", { method: "PUT" });
    expect(peekClientCache(homePath, isObject)).toBeNull();
    const home = clientFetch(homePath);
    finishSave();
    await saving;
    expect(await (await home).json()).toEqual({ meals: [] });
  });

  it("shows a saved plan straight away and never the meals it removed", async () => {
    const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
    const planPath = "/api/weekly-plans/2026-12-28";
    const homePath = "/api/home?date=2026-12-29";
    const fetchMock = vi.fn(async (_input: string, init?: RequestInit) =>
      Response.json({ meals: init?.method === "PUT" ? [] : ["Tacos"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch(planPath);
    await clientFetch(homePath);
    const saved: unknown = await (await clientFetch(planPath, { method: "PUT" })).json();
    rememberClientCache(planPath, saved);

    expect(peekClientCache(homePath, isObject)).toBeNull();
    expect(peekClientCache(planPath, isObject)).toEqual({ meals: [] });
    expect(await (await clientFetch(planPath)).json()).toEqual({ meals: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("still shows old but unchanged data while it refreshes", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ items: ["saved"] })));
    await clientFetch("/api/pantry-items");
    vi.advanceTimersByTime(10 * 60_000);
    expect(peekClientCache("/api/pantry-items", (value): value is object => typeof value === "object" && value !== null)).toEqual({ items: ["saved"] });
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
      .mockResolvedValueOnce(Response.json({ plan: "saved" }))
      .mockResolvedValueOnce(Response.json({ items: ["old"] }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json({ items: ["new"] }));
    vi.stubGlobal("fetch", fetchMock);

    await clientFetch("/api/weekly-plans/2026-12-14");
    await clientFetch("/api/pantry-items");
    await clientFetch("/api/pantry-items/1", { method: "PATCH" });
    expect(await (await clientFetch("/api/weekly-plans/2026-12-14")).json()).toEqual({ plan: "saved" });
    expect(await (await clientFetch("/api/pantry-items")).json()).toEqual({ items: ["new"] });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("refreshes recipe lists and Home when pantry stock changes", async () => {
    const fetchMock = vi.fn(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const paths = ["/api/recipes?view=summary", "/api/home?date=2026-12-20"];

    for (const path of paths) {await clientFetch(path);}
    await clientFetch("/api/pantry-items/1", { method: "PATCH" });
    for (const path of paths) {await clientFetch(path);}
    expect(fetchMock).toHaveBeenCalledTimes(5);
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
