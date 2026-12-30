import { MAX_IMAGE_BYTES } from "@/lib/image-upload";

export const MAX_RECIPE_SOURCE_BYTES = 20 * 1024 * 1024;

type Attempt = [maxSide: number, quality: number];
/** Imports keep small print readable. */
const IMPORT_ATTEMPTS: Attempt[] = [[3000, 0.9], [2600, 0.8], [2200, 0.7], [1800, 0.65]];
/** The same sizes as the iPhone app. */
const COVER_ATTEMPTS: Attempt[] = [[1600, 0.8], [1200, 0.65], [900, 0.5]];
/** Receipts are tall and narrow with small print, so they start larger than other imports. */
const RECEIPT_ATTEMPTS: Attempt[] = [[3000, 0.85], [2600, 0.75], [2200, 0.7], [1800, 0.65], [1500, 0.6]];
/** A cover this small uploads quickly as it is. */
const SMALL_COVER_BYTES = 400 * 1024;

export async function prepareRecipeImage(file: File): Promise<File> {
  return file.size <= MAX_IMAGE_BYTES ? file : shrinkImage(file, IMPORT_ATTEMPTS);
}

/** A cover photo small enough to upload quickly. */
export async function prepareCoverPhoto(file: File): Promise<File> {
  if (file.size <= SMALL_COVER_BYTES) {
    return file;
  }
  const smaller = await shrinkImage(file, COVER_ATTEMPTS);
  return smaller.size < file.size ? smaller : file;
}

/** One of `count` receipt photos, small enough to send together. Redrawing it also drops the photo's hidden details, such as where it was taken. */
export async function prepareReceiptPhoto(file: File, count: number): Promise<File> {
  return shrinkImage(file, RECEIPT_ATTEMPTS, Math.floor(MAX_IMAGE_BYTES / count));
}

async function shrinkImage(file: File, attempts: Attempt[], maxBytes = MAX_IMAGE_BYTES): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Unable to open that image. Please choose another file.");
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to prepare that image in this browser.");
    }

    for (const [maxSide, quality] of attempts) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= maxBytes) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
      }
    }
  } finally {
    bitmap.close();
  }

  throw new Error("Unable to make that image small enough. Try a smaller picture.");
}
