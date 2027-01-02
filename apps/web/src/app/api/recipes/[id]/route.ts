import {
  MAX_JSON_REQUEST_BYTES,
  readBoundedJson,
  RequestTooLargeError,
} from "@/lib/request-json";
import { recipeIdSchema, recipeInputSchema, recipePatchSchema } from "@/schemas/recipe";
import { requireAuth } from "@/lib/auth";
import { ContentBlockedError, contentBlockedResponse } from "@/lib/content-filter";
import { logger } from "@/lib/logger";
import {
  getRecipeById,
  RecipeNotFoundError,
  updateRecipe,
  deleteRecipe,
  setRecipeFavorite,
  changeRecipeNote,
  RecipeNoteError,
} from "@/services/recipe-service";

type RecipeRouteContext = {
  params: Promise<{
    id: string;
  }>;
};

function invalidRecipeIdResponse() {
  return Response.json(
    {
      error: "Invalid recipe ID",
    },
    {
      status: 400,
    },
  );
}

function recipeNotFoundResponse() {
  return Response.json(
    {
      error: "Recipe not found",
    },
    {
      status: 404,
    },
  );
}

function internalServerErrorResponse(error: unknown) {
  logger.error("request.failed", error, { route: "/api/recipes/[id]" });

  return Response.json(
    {
      error: "Internal Server Error",
    },
    {
      status: 500,
    },
  );
}

export async function GET(_request: Request, context: RecipeRouteContext) {
  const auth = await requireAuth(_request);

  if (auth.response) {
    return auth.response;
  }

  const { id } = await context.params;
  const idResult = recipeIdSchema.safeParse(id);

  if (!idResult.success) {
    return invalidRecipeIdResponse();
  }

  try {
    const recipe = await getRecipeById(auth.user.id, idResult.data);

    return Response.json(recipe);
  } catch (error) {
    if (error instanceof RecipeNotFoundError) {
      return recipeNotFoundResponse();
    }

    return internalServerErrorResponse(error);
  }
}

export async function PUT(request: Request, context: RecipeRouteContext) {
  const auth = await requireAuth(request);

  if (auth.response) {
    return auth.response;
  }

  const { id } = await context.params;
  const idResult = recipeIdSchema.safeParse(id);

  if (!idResult.success) {
    return invalidRecipeIdResponse();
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

  const result = recipeInputSchema.safeParse(input);

  if (!result.success) {
    return Response.json(
      {
        error: "Invalid Recipe",
        details: result.error.flatten(),
      },
      {
        status: 400,
      },
    );
  }

  try {
    const recipe = await updateRecipe(auth.user.id, idResult.data, result.data);

    return Response.json(recipe);
  } catch (error) {
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error);
    }
    if (error instanceof RecipeNotFoundError) {
      return recipeNotFoundResponse();
    }

    return internalServerErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RecipeRouteContext) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }

  const { id } = await context.params;
  const idResult = recipeIdSchema.safeParse(id);
  if (!idResult.success) {
    return invalidRecipeIdResponse();
  }

  let input: unknown;
  try {
    input = await readBoundedJson(request, MAX_JSON_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof RequestTooLargeError) {
      return Response.json({ error: "Request body is too large" }, { status: 413 });
    }
    return Response.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const result = recipePatchSchema.safeParse(input);
  if (!result.success) {
    return Response.json({ error: "Invalid Recipe", details: result.error.flatten() }, { status: 400 });
  }

  try {
    const recipe = "note" in result.data
      ? await changeRecipeNote(auth.user.id, idResult.data, result.data.note)
      : await setRecipeFavorite(auth.user.id, idResult.data, result.data.isFavorite);
    return Response.json(recipe);
  } catch (error) {
    if (error instanceof ContentBlockedError) {
      return contentBlockedResponse(error);
    }
    if (error instanceof RecipeNoteError) {
      return Response.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof RecipeNotFoundError) {
      return recipeNotFoundResponse();
    }
    return internalServerErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RecipeRouteContext) {
  const auth = await requireAuth(_request);

  if (auth.response) {
    return auth.response;
  }

  const { id } = await context.params;
  const idResult = recipeIdSchema.safeParse(id);

  if (!idResult.success) {
    return invalidRecipeIdResponse();
  }

  try {
    const recipe = await deleteRecipe(auth.user.id, idResult.data);

    return Response.json(recipe, {
      status: 200,
    });
  } catch (error) {
    if (error instanceof RecipeNotFoundError) {
      return recipeNotFoundResponse();
    }

    return internalServerErrorResponse(error);
  }
}
