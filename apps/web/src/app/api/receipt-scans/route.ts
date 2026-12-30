import { requireAuth } from "@/lib/auth";
import { importAccessResponse } from "@/lib/import-access";
import { importErrorResponse, importLimitResponse } from "@/lib/import-responses";
import { imageContentError, MAX_IMAGE_BYTES, MAX_IMAGE_REQUEST_BYTES } from "@/lib/image-upload";
import { readBoundedJson, RequestTooLargeError } from "@/lib/request-json";
import { receiptScanInputSchema } from "@/schemas/receipt";
import { readReceiptSynchronously } from "@/services/synchronous-import-service";

export const maxDuration = 120;

/** Reads the photos of one receipt into lines to review. Several photos count as one import. */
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
    return error instanceof RequestTooLargeError
      ? Response.json({ error: "These photos are too large together" }, { status: 413 })
      : Response.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const parsed = receiptScanInputSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid receipt scan request" }, { status: 400 });
  }
  for (const image of parsed.data.images) {
    const status = imageContentError(image.data, image.mimeType);
    if (status) {
      const error = status === 413 ? `Photo exceeds ${MAX_IMAGE_BYTES / (1024 * 1024)} MiB` : "Invalid image data";
      return Response.json({ error }, { status });
    }
  }

  const limitResponse = await importLimitResponse(auth.user.id);
  if (limitResponse) {
    return limitResponse;
  }

  try {
    return Response.json({ scan: await readReceiptSynchronously(auth.user.id, parsed.data, request.signal) });
  } catch (error) {
    return importErrorResponse(error, "/api/receipt-scans");
  }
}
