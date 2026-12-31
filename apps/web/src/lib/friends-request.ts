import type { z } from "zod";

import { requireAuth } from "@/lib/auth";
import { noStore } from "@/lib/auth-request";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import { FriendError, type FriendErrorCode } from "@/services/friend-service";

const failures: Record<FriendErrorCode, { status: number; error: string }> = {
  not_found: { status: 404, error: "This is no longer shared with you." },
  name_required: { status: 409, error: "Add your name in Account first, so friends know who you are." },
  invite_unavailable: { status: 410, error: "This invite has expired or has already been used. Ask your friend for a new one." },
  limit_reached: { status: 429, error: "You’ve reached the limit for now. Please try again later." },
  unavailable: { status: 503, error: "Friends is temporarily unavailable. Please try again later." },
};

export function friendErrorResponse(error: unknown, request: Request, route: string) {
  if (error instanceof FriendError) {
    const { status, error: message } = failures[error.code];
    return Response.json({ error: message, code: error.code }, { status, headers: noStore });
  }
  if (error instanceof ContentBlockedError) {
    return contentBlockedResponse(error, noStore);
  }
  logger.error("request.failed", error, { method: request.method, route });
  return Response.json({ error: "Internal Server Error" }, { status: 500, headers: noStore });
}

/** Runs a signed-in request about friends, and turns known problems into messages people can read. */
export async function withFriendAuth(request: Request, route: string, run: (userId: string) => Promise<Response>): Promise<Response> {
  try {
    const auth = await requireAuth(request);
    return auth.response ?? await run(auth.user.id);
  } catch (error) {
    return friendErrorResponse(error, request, route);
  }
}

/** Checks an ID from the address, then runs. */
export async function withId<T>(id: string, schema: z.ZodType<T>, run: (id: T) => Promise<Response>): Promise<Response> {
  const parsed = schema.safeParse(id);
  return parsed.success ? run(parsed.data) : Response.json({ error: "Invalid ID" }, { status: 400, headers: noStore });
}
