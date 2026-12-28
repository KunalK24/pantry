import { type z } from "zod";

import { checkAuthRateLimit } from "@/lib/auth-rate-limit";
import { readBoundedJson, RequestTooLargeError } from "@/lib/request-json";

export const noStore = { "Cache-Control": "no-store" };

type ParsedRequest<T> = { data: T; response: null } | { data: null; response: Response };

/** Reads and validates a JSON body, small unless `maxBytes` says otherwise. Shared by the account routes. */
export async function readAuthRequest<T>(
  request: Request,
  schema: z.ZodType<T>,
  invalidMessage: string,
  maxBytes = 8 * 1024,
): Promise<ParsedRequest<T>> {
  let input: unknown;
  try {
    input = await readBoundedJson(request, maxBytes);
  } catch (error) {
    const isTooLarge = error instanceof RequestTooLargeError;
    return {
      data: null,
      response: Response.json(
        { error: isTooLarge ? "Request body is too large" : "Malformed JSON" },
        { status: isTooLarge ? 413 : 400, headers: noStore },
      ),
    };
  }

  const parsed = schema.safeParse(input);
  return parsed.success
    ? { data: parsed.data, response: null }
    : { data: null, response: Response.json({ error: invalidMessage }, { status: 400, headers: noStore }) };
}

/** Returns a response when the attempt must stop, or null when it may continue. */
export async function limitAuthRequest(
  action: Parameters<typeof checkAuthRateLimit>[0],
  subject: string,
  request: Request,
): Promise<Response | null> {
  const rateLimit = await checkAuthRateLimit(action, subject, request);
  if (rateLimit.status === "limited") {
    return Response.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429, headers: { ...noStore, "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }
  return rateLimit.status === "unavailable"
    ? Response.json({ error: "Service Unavailable" }, { status: 503, headers: noStore })
    : null;
}
