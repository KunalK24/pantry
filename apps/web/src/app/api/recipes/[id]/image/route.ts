import { z } from "zod";

import { requireAuth } from "@/lib/auth";
import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { logger } from "@/lib/logger";
import { recipeIdSchema } from "@/schemas/recipe";
import {
  deleteRecipeImage,
  getRecipeImage,
  getRecipeImageVersion,
  RecipeImageError,
  type RecipeImageSize,
  saveImportedRecipeImage,
  saveRecipeImage,
} from "@/services/recipe-image-service";
import { RecipeNotFoundError } from "@/services/recipe-service";

type Context = { params: Promise<{ id: string }> };
const importBodySchema = z.object({ importJobId: z.cuid() });
const MAX_SAVED_IMAGE_BYTES = 5 * 1024 * 1024;

async function contextFor(request: Request, context: Context) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return { response: auth.response };
  }
  const id = recipeIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return { response: Response.json({ error: "Invalid recipe ID" }, { status: 400 }) };
  }
  return { userId: auth.user.id, recipeId: id.data };
}

function errorResponse(error: unknown) {
  if (error instanceof RecipeNotFoundError) {
    return Response.json({ error: "Recipe not found" }, { status: 404 });
  }
  if (error instanceof RecipeImageError) {
    const status = error.code === "too_large" ? 413 : error.code === "source_unavailable" ? 502 : 400;
    return Response.json({ error: error.code }, { status });
  }
  logger.error("request.failed", error, { route: "/api/recipes/[id]/image" });
  return Response.json({ error: "Internal Server Error" }, { status: 500 });
}

async function readBoundedBody(request: Request, limit: number): Promise<Buffer> {
  if (Number(request.headers.get("content-length")) > limit) {
    throw new RecipeImageError("too_large");
  }
  const reader = request.body?.getReader();
  if (!reader) {
    throw new RecipeImageError("invalid_image");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RecipeImageError("too_large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** A photo address with the current version never changes. Any other address is checked each time. */
function cacheHeaders(request: Request, version: string, size: RecipeImageSize) {
  const isVersioned = new URL(request.url).searchParams.get("v") === version;
  return {
    "Cache-Control": isVersioned ? "private, max-age=31536000, immutable" : "private, no-cache",
    ETag: entityTag(version, size),
    Vary: "Authorization, Cookie",
  };
}

const entityTag = (version: string, size: RecipeImageSize) => `"${version}${size === "thumb" ? "-thumb" : ""}"`;
const sizeSchema = z.enum(["full", "thumb"]).default("full");

export async function GET(request: Request, context: Context) {
  const scope = await contextFor(request, context);
  if (scope.response) {
    return scope.response;
  }
  const size = sizeSchema.safeParse(new URL(request.url).searchParams.get("size") ?? undefined);
  if (!size.success) {
    return Response.json({ error: "Invalid image size" }, { status: 400 });
  }
  try {
    const version = await getRecipeImageVersion(scope.userId!, scope.recipeId!);
    const knownVersions = request.headers.get("if-none-match")?.split(",").map((tag) => tag.trim().replace(/^W\//u, ""));
    if (version && knownVersions?.includes(entityTag(version, size.data))) {
      return new Response(null, { status: 304, headers: cacheHeaders(request, version, size.data) });
    }
    const image = version ? await getRecipeImage(scope.userId!, scope.recipeId!, size.data) : null;
    if (!image) {
      return Response.json({ error: "Image not found" }, { status: 404 });
    }
    // Existing images may have been saved before new uploads were capped at 3 MiB.
    if (image.data.length > MAX_SAVED_IMAGE_BYTES) {
      throw new RecipeImageError("too_large");
    }
    return new Response(new Uint8Array(image.data), {
      headers: {
        "Content-Type": image.mimeType,
        "Content-Length": String(image.data.length),
        ...cacheHeaders(request, image.version, size.data),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const scope = await contextFor(request, context);
  if (scope.response) {
    return scope.response;
  }
  try {
    let image: Awaited<ReturnType<typeof saveRecipeImage>>;
    const contentType = request.headers.get("content-type") || "";
    if (contentType.startsWith("multipart/form-data")) {
      const body = await readBoundedBody(request, MAX_IMAGE_BYTES + 64 * 1024);
      const bounded = new Request(request.url, {
        method: "POST",
        headers: { "content-type": contentType },
        body: new Uint8Array(body),
      });
      const form = await bounded.formData();
      const file = form.get("file");
      if (!(file instanceof File) || [...form.keys()].some((key) => key !== "file") || form.getAll("file").length !== 1) {
        return Response.json({ error: "Invalid upload" }, { status: 400 });
      }
      if (file.size > MAX_IMAGE_BYTES) {
        throw new RecipeImageError("too_large");
      }
      image = await saveRecipeImage(scope.userId!, scope.recipeId!, Buffer.from(await file.arrayBuffer()), file.type);
    } else if (contentType.startsWith("application/json")) {
      const body = await readBoundedBody(request, 1024);
      const parsed = importBodySchema.safeParse(JSON.parse(body.toString("utf8")));
      if (!parsed.success) {
        return Response.json({ error: "Invalid input" }, { status: 400 });
      }
      image = await saveImportedRecipeImage(scope.userId!, scope.recipeId!, parsed.data.importJobId);
    } else {
      return Response.json({ error: "Unsupported content type" }, { status: 415 });
    }
    return Response.json(image);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return Response.json({ error: "Invalid input" }, { status: 400 });
    }
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const scope = await contextFor(request, context);
  if (scope.response) {
    return scope.response;
  }
  try {
    await deleteRecipeImage(scope.userId!, scope.recipeId!);
    return new Response(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}
