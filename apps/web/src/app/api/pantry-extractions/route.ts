import { requireAuth } from "@/lib/auth";
import { importAccessResponse } from "@/lib/import-access";
import { importErrorResponse, importLimitResponse } from "@/lib/import-responses";
import { imageContentError, MAX_IMAGE_REQUEST_BYTES } from "@/lib/image-upload";
import { readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { pantryExtractionRequestSchema } from "@/schemas/pantry-item";
import { extractPantrySynchronously } from "@/services/synchronous-import-service";

export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) {
    return auth.response;
  }
  const accessResponse = await importAccessResponse(auth.user.id);
  if (accessResponse) {
    return accessResponse;
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_IMAGE_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof RequestTooLargeError) {
      return Response.json(
        { error: "Pantry Extraction request is too large" },
        { status: 413 },
      );
    }
    return Response.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const parsed = pantryExtractionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid pantry extraction request" },
      { status: 400 },
    );
  }

  const errorStatus = imageContentError(
    parsed.data.image.data,
    parsed.data.image.mimeType,
  );
  if (errorStatus) {
    return Response.json(
      {
        error:
          errorStatus === 413 ? "Image exceeds 3 MiB" : "Invalid image data",
      },
      { status: errorStatus },
    );
  }

  const limitResponse = await importLimitResponse(auth.user.id);
  if (limitResponse) {
    return limitResponse;
  }

  try {
    const draft = await extractPantrySynchronously(auth.user.id, parsed.data, request.signal);
    return Response.json({ draft });
  } catch (error) {
    return importErrorResponse(error, "/api/pantry-extractions");
  }
}
