import { isAccountResponse, type AccountUser } from "@pantry/shared/account";

import { clientFetch } from "@/lib/client-cache";

const FAILED = "That didn't work. Please try again later.";
const UNREACHABLE = "Unable to reach the server. Please try again.";

async function failureMessage(response: Response): Promise<string> {
  if (response.status === 401) {
    return "Your session has ended. Sign in again.";
  }
  const payload: unknown = await response.json().catch(() => null);
  return typeof payload === "object" && payload !== null && "error" in payload &&
    typeof payload.error === "string" && response.status !== 500
    ? payload.error
    : FAILED;
}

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
    return await failureMessage(response);
  } catch {
    return UNREACHABLE;
  }
}

/** Saves a change to the name or photo. Returns the updated account, or an error message. */
export async function saveProfile(
  path: "/api/account/profile" | "/api/account/photo",
  method: "PATCH" | "POST" | "DELETE",
  body?: unknown,
): Promise<{ user: AccountUser } | { error: string }> {
  try {
    const response = await clientFetch(path, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      return { error: await failureMessage(response) };
    }
    const payload: unknown = await response.json().catch(() => null);
    return isAccountResponse(payload) ? payload : { error: FAILED };
  } catch {
    return { error: UNREACHABLE };
  }
}
