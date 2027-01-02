import { getApiBaseUrl } from "@/config";

export type ApiErrorKind = "configuration" | "network" | "http" | "invalid-response";

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiErrorKind,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  token?: string;
  body?: unknown;
  formData?: FormData;
  timeoutMs?: number;
};

const REQUEST_TIMEOUT_MS = 15_000;
const CACHE_FRESH_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;
type CacheEntry = { value: unknown; savedAt: number };
const cache = new Map<string, CacheEntry>();
let cacheToken: string | undefined;
let cacheGeneration = 0;

function invalidateApiCache() {
  cacheGeneration += 1;
  cache.clear();
}

/** Requests that change what is in the pantry, or when it should be used. */
const PANTRY_CHANGE = /^\/api\/(pantry-items|cooked-meals|grocery-lists\/[^/]+\/transfer-to-pantry)(\/|$)/u;
const pantryListeners = new Set<() => void>();

/** Calls back after this app changes the pantry. Returns a function that stops it. */
export function onPantryChange(listener: () => void): () => void {
  pantryListeners.add(listener);
  return () => { pantryListeners.delete(listener); };
}

export function clearApiCache() {
  invalidateApiCache();
  cacheToken = undefined;
}

function setCacheToken(token?: string) {
  if (cacheToken !== token) {
    clearApiCache();
    cacheToken = token;
  }
}

function copyCached<T>(value: T, isResponse: (value: unknown) => value is T): T {
  const copy: unknown = JSON.parse(JSON.stringify(value));
  if (!isResponse(copy)) {
    throw new ApiError("invalid-response", "Cached Pantry data is invalid.");
  }
  return copy;
}

export function peekJson<T>(path: `/${string}`, isResponse: (value: unknown) => value is T, token?: string): T | null {
  setCacheToken(token);
  const entry = cache.get(path);
  return entry && isResponse(entry.value) ? copyCached(entry.value, isResponse) : null;
}

async function request<T>(
  path: `/${string}`,
  options: RequestOptions,
  readResponse: (response: Response) => Promise<T>,
): Promise<T> {
  let url: string;
  try {
    url = `${getApiBaseUrl()}${path}`;
  } catch (error) {
    throw new ApiError(
      "configuration",
      error instanceof Error ? error.message : "Invalid API configuration.",
    );
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new ApiError("network", "Request timed out. Check your connection and try again."));
    }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  });

  const performRequest = async () => {
    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? "GET",
        headers,
        signal: controller.signal,
        ...(options.formData ? { body: options.formData } :
          options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
    } catch {
      throw new ApiError("network", "Unable to reach Pantry. Check the server and try again.");
    }

    if (!response.ok) {
      if (response.status === 401) clearApiCache();
      // Gone, or changed somewhere else: the copy here is out of date.
      else if (response.status === 404 || response.status === 409) cache.delete(path);
      const payload: unknown = await response.json().catch(() => null);
      const message =
        typeof payload === "object" && payload !== null && "error" in payload &&
        typeof payload.error === "string"
          ? payload.error
          : `Pantry returned HTTP ${response.status}.`;
      throw new ApiError("http", message, response.status);
    }

    const result = await readResponse(response);
    if ((options.method ?? "GET") !== "GET") {
      invalidateApiCache();
      if (PANTRY_CHANGE.test(path)) pantryListeners.forEach((listener) => listener());
    }
    return result;
  };

  try {
    return await Promise.race([performRequest(), deadline]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

async function parseJson<T>(response: Response, isResponse: (value: unknown) => value is T): Promise<T> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("invalid-response", "Pantry returned an unreadable response.");
  }
  if (!isResponse(payload)) {
    throw new ApiError("invalid-response", "Pantry returned an unexpected response.");
  }
  return payload;
}

export async function getJson<T>(
  path: `/${string}`,
  isResponse: (value: unknown) => value is T,
  token?: string,
  force = false,
): Promise<T> {
  setCacheToken(token);
  const entry = cache.get(path);
  if (!force && entry && Date.now() - entry.savedAt < CACHE_FRESH_MS && isResponse(entry.value)) {
    return copyCached(entry.value, isResponse);
  }
  const requestGeneration = cacheGeneration;
  const result = await request(path, { token }, (response) => parseJson(response, isResponse));
  if (requestGeneration !== cacheGeneration) {
    if (cacheToken !== token) {
      throw new ApiError("http", "Your session changed. Sign in again.", 401);
    }
    return getJson(path, isResponse, token, true);
  }
  cache.delete(path);
  cache.set(path, { value: copyCached(result, isResponse), savedAt: Date.now() });
  if (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value!);
  }
  return result;
}

export async function postJson<T>(
  path: `/${string}`,
  body: unknown,
  isResponse: (value: unknown) => value is T,
  token?: string,
  timeoutMs?: number,
): Promise<T> {
  return request(path, { method: "POST", body, token, timeoutMs }, (response) => parseJson(response, isResponse));
}

export async function putJson<T>(
  path: `/${string}`,
  body: unknown,
  isResponse: (value: unknown) => value is T,
  token: string,
): Promise<T> {
  return request(path, { method: "PUT", body, token }, (response) => parseJson(response, isResponse));
}

export async function postFormJson<T>(
  path: `/${string}`,
  formData: FormData,
  isResponse: (value: unknown) => value is T,
  token: string,
  timeoutMs?: number,
): Promise<T> {
  return request(path, { method: "POST", formData, token, timeoutMs }, (response) => parseJson(response, isResponse));
}

export async function patchJson<T>(
  path: `/${string}`,
  body: unknown,
  isResponse: (value: unknown) => value is T,
  token: string,
): Promise<T> {
  return request(path, { method: "PATCH", body, token }, (response) => parseJson(response, isResponse));
}

export async function deleteJson<T>(
  path: `/${string}`,
  isResponse: (value: unknown) => value is T,
  token: string,
): Promise<T> {
  return request(path, { method: "DELETE", token }, (response) => parseJson(response, isResponse));
}

export async function deleteNoContent(path: `/${string}`, token: string): Promise<void> {
  return request(path, { method: "DELETE", token }, async (response) => {
    if (response.status !== 204) {
      throw new ApiError("invalid-response", "Pantry returned an unexpected response.");
    }
  });
}

export async function postNoContent(
  path: `/${string}`,
  token: string,
  body?: unknown,
  timeoutMs?: number,
): Promise<void> {
  return request(path, { method: "POST", token, body, timeoutMs }, async (response) => {
    if (response.status !== 204) {
      throw new ApiError("invalid-response", "Pantry returned an unexpected response.");
    }
  });
}
