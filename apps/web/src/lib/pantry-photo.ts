import { z } from "zod";

import { clientFetch } from "@/lib/client-cache";
import { preparePantryImportImage, readImageData } from "@/lib/pantry-import-image";
import { pantryExtractionSchema, type PantryExtraction } from "@/schemas/pantry-item";

const TIMEOUT_MS = 100_000;
const responseSchema = z.object({ draft: pantryExtractionSchema });
const errorSchema = z.object({ error: z.string() });

/** Sends a photo of groceries to be read by AI. Throws an error whose message can be shown. */
export async function readPantryPhoto(photo: File, signal: AbortSignal): Promise<PantryExtraction["items"]> {
  const image = await preparePantryImportImage(photo);
  const data = await readImageData(image);
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  let payload: unknown;
  try {
    response = await clientFetch("/api/pantry-extractions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "image", image: { mimeType: image.type, data } }),
      signal: AbortSignal.any([signal, deadline]),
    });
    payload = await response.json().catch(() => null);
  } catch {
    throw new Error(deadline.aborted
      ? "Reading the photo took too long. Please try again."
      : "Unable to reach the server. Please try again.");
  }
  if (!response.ok) {
    const failure = errorSchema.safeParse(payload);
    throw new Error(failure.success ? failure.data.error : "Unable to read this photo. Please try again.");
  }
  const parsed = responseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("Unable to read this photo. Please try again.");
  }
  return parsed.data.draft.items;
}
