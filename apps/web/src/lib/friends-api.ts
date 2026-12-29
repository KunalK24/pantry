import { clientFetch } from "@/lib/client-cache";

export class FriendRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string | null) {
    super(message);
    this.name = "FriendRequestError";
  }
}

/** Sends a request about friends. Throws a message that can be shown as it is. */
async function send(path: string, method: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await clientFetch(path, {
      method,
      signal,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new FriendRequestError("Unable to reach the server. Please try again.", 0, null);
  }
  if (response.ok) {
    return response;
  }
  const payload: unknown = await response.json().catch(() => null);
  const read = (key: "error" | "code") => typeof payload === "object" && payload !== null && key in payload
    ? String((payload as Record<string, unknown>)[key]) : null;
  throw new FriendRequestError(
    response.status === 401 ? "Your session has ended. Sign in again."
      : response.status >= 500 && response.status !== 503 ? "That didn’t work. Please try again."
        : read("error") ?? "That didn’t work. Please try again.",
    response.status,
    read("code"),
  );
}

export async function friendRequest<T>(path: string, isResponse: (value: unknown) => value is T, { method = "GET", body, signal }: {
  method?: "GET" | "POST" | "PATCH"; body?: unknown; signal?: AbortSignal;
} = {}): Promise<T> {
  const payload: unknown = await (await send(path, method, body, signal)).json().catch(() => null);
  if (!isResponse(payload)) {
    throw new FriendRequestError("That didn’t work. Please try again.", 0, null);
  }
  return payload;
}

/** For changes that return nothing. */
export async function changeFriends(path: string, method: "POST" | "DELETE", body?: unknown): Promise<void> {
  await send(path, method, body);
}

export function errorMessage(error: unknown): string {
  return error instanceof FriendRequestError ? error.message : "That didn’t work. Please try again.";
}
