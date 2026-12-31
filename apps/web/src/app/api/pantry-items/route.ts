import {
  MAX_JSON_REQUEST_BYTES,
  readBoundedJson,
  RequestTooLargeError,
} from "@/lib/request-json";
import { pantryItemInputSchema } from "@/schemas/pantry-item";
import { requireAuth } from "@/lib/auth";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import { InvalidPageCursorError } from "@/lib/page-cursor";
import { pantryPageQuerySchema } from "@/schemas/list-page";
import {
  createPantryItem,
  listPantryItems,
  listPantryPage,
  PantryItemConflictError,
} from "@/services/pantry-item-service";

function internalServerErrorResponse(error: unknown) {
  logger.error("request.failed", error, { route: "/api/pantry-items" });

  return Response.json(
    {
      error: "Internal Server Error",
    },
    {
      status: 500,
    },
  );
}

export async function GET(request: Request) {
  const auth = await requireAuth(request);

  if (auth.response) {
    return auth.response;
  }

  const { view, ...filters } = Object.fromEntries(new URL(request.url).searchParams);
  const query = pantryPageQuerySchema.safeParse(filters);

  if (view !== undefined && (view !== "page" || !query.success)) {
    return Response.json({ error: "Invalid pantry filters" }, { status: 400 });
  }

  try {
    if (view === "page" && query.success) {
      return Response.json(await listPantryPage(auth.user.id, query.data));
    }

    const items = await listPantryItems(auth.user.id);

    return Response.json({ items });
  } catch (error) {
    if (error instanceof InvalidPageCursorError) {
      return Response.json({ error: "Invalid pantry filters" }, { status: 400 });
    }
    return internalServerErrorResponse(error);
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
    if (error instanceof RequestTooLargeError) {
      return Response.json(
        { error: "Request body is too large" },
        { status: 413 },
      );
    }
    return Response.json(
      {
        error: "Malformed JSON",
      },
      {
        status: 400,
      },
    );
  }

  const result = pantryItemInputSchema.safeParse(input);

  if (!result.success) {
    return Response.json(
      {
        error: "Invalid pantry item",
        details: result.error.flatten(),
      },
      {
        status: 400,
      },
    );
  }

  try {
    const item = await createPantryItem(auth.user.id, result.data);

    return Response.json(item, {
      status: 201,
    });
  } catch (error) {
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error);
    }
    if (error instanceof PantryItemConflictError) {
      return Response.json(
        {
          error: "Pantry item already exists",
        },
        {
          status: 409,
        },
      );
    }

    return internalServerErrorResponse(error);
  }
}
