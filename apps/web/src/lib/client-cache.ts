const FRESH_MS = 2 * 60 * 1000;
const MAX_ENTRIES = 50;
const AUTH_CHANGE_KEY = "pantry.auth.changed";

type Entry = { value: unknown; savedAt: number; invalidated: boolean };
const entries = new Map<string, Entry>();
let generation = 0;
let userId: string | null = null;
let sessionRequest: Promise<void> | null = null;
const sessionEndingPaths = new Set([
  "/api/auth/sign-out",
  "/api/auth/password-reset/confirm",
  "/api/account/delete",
]);
const pathVersions = new Map<string, number>();
let isWatchingBrowser = false;
/** Coming back to a tab fires two events at once, so the second is skipped. */
const RETURN_GAP_MS = 1000;
let lastReturn = 0;
const returnListeners = new Set<() => void>();

function watchBrowser() {
  if (isWatchingBrowser || typeof window === "undefined") {
    return;
  }
  isWatchingBrowser = true;
  window.addEventListener("focus", handleReturn);
  document.addEventListener("visibilitychange", handleReturn);
  window.addEventListener("storage", (event) => {
    if (event.key === AUTH_CHANGE_KEY) {
      setClientCacheUser(null);
    }
  });
}

function handleReturn() {
  if (document.visibilityState === "hidden" || Date.now() - lastReturn < RETURN_GAP_MS) {
    return;
  }
  lastReturn = Date.now();
  // Another tab or the phone may have changed anything. Old copies still show while new ones load.
  for (const entry of entries.values()) {
    entry.savedAt = 0;
  }
  returnListeners.forEach((listener) => listener());
}

/** Calls `listener` when the person comes back to this tab or window, so an open page can load again. Returns a function that stops it. */
export function onReturn(listener: () => void): () => void {
  watchBrowser();
  returnListeners.add(listener);
  return () => { returnListeners.delete(listener); };
}

function announceAuthChange() {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(AUTH_CHANGE_KEY, `${Date.now()}:${Math.random()}`);
  } catch {
    // Cache isolation in this tab still works when storage is unavailable.
  }
}

function key(path: string) {
  return `${userId}:${path}`;
}

export function clearClientCache() {
  generation += 1;
  entries.clear();
  pathVersions.clear();
}

export function setClientCacheUser(nextUserId: string | null) {
  if (userId !== nextUserId) {
    clearClientCache();
    userId = nextUserId;
  }
}

export function invalidateClientCache(paths: string[]) {
  for (const path of paths) {
    pathVersions.set(path, (pathVersions.get(path) ?? 0) + 1);
  }
  for (const [cacheKey, entry] of entries) {
    if (paths.some((path) => cacheKey.startsWith(`${userId}:${path}`))) {
      entry.invalidated = true;
    }
  }
}

function pathVersion(path: string) {
  let version = 0;
  for (const [prefix, value] of pathVersions) {
    if (path.startsWith(prefix)) {
      version += value;
    }
  }
  return version;
}

/** A remembered copy to show while the page refreshes. Null once a change has made it wrong. */
export function peekClientCache<T>(path: string, isValue: (value: unknown) => value is T): T | null {
  watchBrowser();
  if (!userId) {
    return null;
  }
  const entry = entries.get(key(path));
  return entry && !entry.invalidated && isValue(entry.value) ? structuredClone(entry.value) : null;
}

function remember(cacheKey: string, value: unknown) {
  entries.delete(cacheKey);
  entries.set(cacheKey, { value, savedAt: Date.now(), invalidated: false });
  if (entries.size > MAX_ENTRIES) {
    entries.delete(entries.keys().next().value!);
  }
}

/** Keeps what a save returned, so the next read of `path` is current without a request. */
export function rememberClientCache(path: string, value: unknown) {
  if (userId) {
    remember(key(path), structuredClone(value));
  }
}

function shouldCache(path: string) {
  return path.startsWith("/api/") && !path.startsWith("/api/auth/");
}

function readUserId(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("user" in value)) {
    return null;
  }
  const user = value.user;
  return typeof user === "object" && user !== null && "id" in user && typeof user.id === "string" ? user.id : null;
}

async function establishSession() {
  if (userId || sessionRequest) {
    return sessionRequest;
  }
  sessionRequest = (async () => {
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    if (response.ok) {
      setClientCacheUser(readUserId(await response.json().catch(() => null)));
    } else if (response.status === 401) {
      setClientCacheUser(null);
    }
  })().catch(() => {
    // A temporary auth lookup failure must not hide the page's own error state.
  }).finally(() => { sessionRequest = null; });
  return sessionRequest;
}

// Recipe lists and the Home screen include pantry availability, so stock changes affect them.
const STOCK_PATHS = [
  "/api/pantry-items", "/api/recipes", "/api/recipe-recommendations", "/api/grocery-lists",
  "/api/home", "/api/ingredient-names", "/api/friends", "/api/recipe-bank",
];

function affectedPaths(path: string): string[] {
  if (path.startsWith("/api/recipe-imports")) {
    return [];
  }
  if (path.startsWith("/api/recipes")) {
    return ["/api/recipes", "/api/recipe-recommendations", "/api/grocery-lists", "/api/home", "/api/ingredient-names", "/api/friends", "/api/recipe-bank"];
  }
  if (path.startsWith("/api/recipe-bank")) {
    return ["/api/recipe-bank", "/api/recipes", "/api/recipe-recommendations", "/api/grocery-lists", "/api/home", "/api/ingredient-names"];
  }
  if (path.startsWith("/api/friends")) {
    // Sharing, saving and removing someone change recipe lists and Home. Making an invite or a report changes nothing shown yet.
    return path.startsWith("/api/friends/invites/preview") || path.startsWith("/api/friends/reports") ? []
      : path === "/api/friends/seen" ? ["/api/friends"]
      : path === "/api/friends/invites" ? []
      : ["/api/friends", "/api/recipes", "/api/recipe-recommendations", "/api/home", "/api/ingredient-names"];
  }
  if (path.startsWith("/api/pantry-items") || path.startsWith("/api/pantry-extractions")) {
    return STOCK_PATHS;
  }
  if (path.startsWith("/api/staples")) {
    return ["/api/staples", "/api/recipes", "/api/recipe-recommendations", "/api/grocery-lists", "/api/home", "/api/friends", "/api/recipe-bank"];
  }
  if (path.startsWith("/api/cooked-meals")) {
    return [...STOCK_PATHS, "/api/weekly-plans"];
  }
  if (path.startsWith("/api/weekly-plans")) {
    return ["/api/weekly-plans", "/api/home"];
  }
  if (path.startsWith("/api/grocery-lists")) {
    if (path.endsWith("/preview")) {
      return [];
    }
    return path.endsWith("/transfer-to-pantry") ? STOCK_PATHS : ["/api/grocery-lists", "/api/home"];
  }
  return [path];
}

/** Plans and lists save in the background, so another page can ask for them before the save is done. */
const BACKGROUND_SAVE_PATHS = ["/api/weekly-plans", "/api/grocery-lists"];
const MAX_WRITE_WAIT_MS = 8000;
const pendingWrites = new Set<{ paths: string[]; done: Promise<unknown> }>();

/** Holds a read until the saves that change its answer are done, so it never shows what was just replaced. */
async function waitForWrites(path: string) {
  const deadline = Date.now() + MAX_WRITE_WAIT_MS;
  while (Date.now() < deadline) {
    const writes = [...pendingWrites].filter(({ paths }) => paths.some((prefix) => path.startsWith(prefix)));
    if (!writes.length) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.allSettled(writes.map(({ done }) => done)),
      new Promise((resolve) => { timer = setTimeout(resolve, deadline - Date.now()); }),
    ]);
    clearTimeout(timer);
    // Lets a save that was waiting behind this one start first.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

export function clientFetch(input: string, init?: RequestInit): Promise<Response> {
  const isWrite = (init?.method?.toUpperCase() ?? "GET") !== "GET";
  if (!isWrite || !BACKGROUND_SAVE_PATHS.some((path) => input.startsWith(path))) {
    return sendRequest(input, init);
  }
  const paths = affectedPaths(input);
  if (!paths.length) {
    return sendRequest(input, init);
  }
  invalidateClientCache(paths);
  const done = sendRequest(input, init);
  const write = { paths, done };
  pendingWrites.add(write);
  const release = () => { pendingWrites.delete(write); };
  done.then(release, release);
  return done;
}

async function sendRequest(input: string, init?: RequestInit): Promise<Response> {
  watchBrowser();
  const method = init?.method?.toUpperCase() ?? "GET";
  if (method === "GET" && pendingWrites.size > 0) {
    await waitForWrites(input);
  }
  const cacheable = method === "GET" && shouldCache(input) && init?.cache !== "no-store";
  if (init?.signal?.aborted) {
    throw new DOMException("Request aborted", "AbortError");
  }
  if (cacheable && !userId) {
    await establishSession();
    if (init?.signal?.aborted) {
      throw new DOMException("Request aborted", "AbortError");
    }
  }
  const scopedKey = userId ? key(input) : null;
  const entry = cacheable && scopedKey ? entries.get(scopedKey) : undefined;
  if (entry && !entry.invalidated && init?.cache !== "reload" && Date.now() - entry.savedAt < FRESH_MS) {
    return Response.json(structuredClone(entry.value));
  }

  const requestGeneration = generation;
  const requestPathVersion = pathVersion(input);
  const requestUserId = userId;
  const response = await fetch(input, init);
  if (input === "/api/auth/me") {
    if (response.ok) {
      setClientCacheUser(readUserId(await response.clone().json().catch(() => null)));
    } else if (response.status === 401) {
      setClientCacheUser(null);
    }
  } else if ((input === "/api/auth/sign-in" || input === "/api/auth/sign-up") && response.ok) {
    setClientCacheUser(readUserId(await response.clone().json().catch(() => null)));
    announceAuthChange();
  } else if (sessionEndingPaths.has(input) && response.ok) {
    setClientCacheUser(null);
    announceAuthChange();
  } else if (response.status === 401) {
    setClientCacheUser(null);
  } else if (method !== "GET" && response.ok && input.startsWith("/api/")) {
    invalidateClientCache(affectedPaths(input));
  } else if (cacheable && scopedKey && response.ok && response.headers.get("content-type")?.includes("application/json") && requestGeneration === generation && requestPathVersion === pathVersion(input) && requestUserId === userId) {
    const value: unknown = await response.clone().json().catch(() => null);
    if (value !== null && requestGeneration === generation && requestPathVersion === pathVersion(input) && requestUserId === userId) {
      remember(scopedKey, value);
    }
  } else if (cacheable && scopedKey && response.status === 404) {
    entries.delete(scopedKey);
  }
  if (cacheable && requestGeneration !== generation && response.status !== 401) {
    throw new DOMException("Request superseded by a change", "AbortError");
  }
  if (cacheable && requestPathVersion !== pathVersion(input) && response.status !== 401) {
    // A write landed while this read was in flight. Fetch the current state for
    // the waiting page instead of leaving its loading state unresolved.
    return clientFetch(input, init);
  }
  return response;
}
