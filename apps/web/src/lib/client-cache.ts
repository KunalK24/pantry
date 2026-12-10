const FRESH_MS = 2 * 60 * 1000;
const MAX_ENTRIES = 50;

type Entry = { value: unknown; savedAt: number };
const entries = new Map<string, Entry>();
let generation = 0;

export function clearClientCache() {
  generation += 1;
  entries.clear();
}

export function peekClientCache<T>(path: string, isValue: (value: unknown) => value is T): T | null {
  const entry = entries.get(path);
  return entry && isValue(entry.value) ? structuredClone(entry.value) : null;
}

function shouldCache(path: string) {
  return path.startsWith("/api/") && !path.startsWith("/api/auth/");
}

export async function clientFetch(input: string, init?: RequestInit): Promise<Response> {
  const method = init?.method?.toUpperCase() ?? "GET";
  const cacheable = method === "GET" && shouldCache(input);
  const entry = cacheable ? entries.get(input) : undefined;
  if (init?.signal?.aborted) {
    throw new DOMException("Request aborted", "AbortError");
  }
  if (entry && init?.cache !== "reload" && Date.now() - entry.savedAt < FRESH_MS) {
    return Response.json(structuredClone(entry.value));
  }

  const requestGeneration = generation;
  const response = await fetch(input, init);
  if (response.status === 401) {
    clearClientCache();
  } else if (method !== "GET" && response.ok && input.startsWith("/api/")) {
    clearClientCache();
  } else if (cacheable && response.ok && response.headers.get("content-type")?.includes("application/json") && requestGeneration === generation) {
    const value: unknown = await response.clone().json().catch(() => null);
    if (value !== null && requestGeneration === generation) {
      entries.delete(input);
      entries.set(input, { value, savedAt: Date.now() });
      if (entries.size > MAX_ENTRIES) {
        entries.delete(entries.keys().next().value!);
      }
    }
  } else if (cacheable && (response.status === 401 || response.status === 404)) {
    entries.delete(input);
  }
  if (cacheable && requestGeneration !== generation && response.status !== 401) {
    throw new DOMException("Request superseded by a change", "AbortError");
  }
  return response;
}
