import { MAX_STAPLES } from "@pantry/shared/staples";

import { requireAuth } from "@/lib/auth";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import { MAX_JSON_REQUEST_BYTES, readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { stapleInputSchema } from "@/schemas/staple";
import { addStaple, listStaples, StapleLimitError } from "@/services/staple-service";

function internalServerErrorResponse(error: unknown, method: string) {
  logger.error("request.failed", error, { method, route: "/api/staples" });
  return Response.json({ error: "Internal Server Error" }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }

  try {
    return Response.json(await listStaples(auth.user.id));
  } catch (error) {
    return internalServerErrorResponse(error, "GET");
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }

  let input: unknown;
  try {
    input = await readBoundedJson(request, MAX_JSON_REQUEST_BYTES);
  } catch (error) {
    return error instanceof RequestTooLargeError
      ? Response.json({ error: "Request body is too large" }, { status: 413 })
      : Response.json({ error: "Malformed JSON" }, { status: 400 });
  }
  const result = stapleInputSchema.safeParse(input);
  if (!result.success) {
    return Response.json({ error: "Invalid staple", details: result.error.flatten() }, { status: 400 });
  }

  try {
    return Response.json(await addStaple(auth.user.id, result.data.name));
  } catch (error) {
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error);
    }
    if (error instanceof StapleLimitError) {
      return Response.json({ error: `You can have up to ${MAX_STAPLES} staples. Remove one to add another.` }, { status: 409 });
    }
    return internalServerErrorResponse(error, "POST");
  }
}
