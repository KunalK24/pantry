import { MAX_IMAGE_BYTES } from "@/lib/image-upload";

export const MAX_RECIPE_SOURCE_BYTES = 20 * 1024 * 1024;

export async function prepareRecipeImage(file: File): Promise<File> {
  if (file.size <= MAX_IMAGE_BYTES) {
    return file;
  }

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

    for (const [maxSide, quality] of [[3000, 0.9], [2600, 0.8], [2200, 0.7], [1800, 0.65]]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= MAX_IMAGE_BYTES) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
      }
    }
  } finally {
    bitmap.close();
  }

  throw new Error("Unable to fit that image for import. Try a smaller picture.");
}
