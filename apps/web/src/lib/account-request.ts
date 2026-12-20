import { clientFetch } from "@/lib/client-cache";

/** Posts an account change. Returns an error message, or null when it succeeded. */
export async function postAccountRequest(path: string, body: unknown): Promise<string | null> {
  try {
    const response = await clientFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) {
      return null;
    }
    if (response.status === 401) {
      return "Your session has ended. Sign in again.";
    }
    const payload: unknown = await response.json().catch(() => null);
    return typeof payload === "object" && payload !== null && "error" in payload &&
      typeof payload.error === "string" && response.status !== 500
      ? payload.error
      : "That didn't work. Please try again later.";
  } catch {
    return "Unable to reach the server. Please try again.";
  }
}
