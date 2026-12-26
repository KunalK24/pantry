import { MAX_RECIPE_SOURCE_BYTES, prepareRecipeImage } from "@/lib/recipe-import-image";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function preparePantryImportImage(file: File): Promise<File> {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }
  if (file.size === 0) {
    throw new Error("Choose an image that is not empty.");
  }
  if (file.size > MAX_RECIPE_SOURCE_BYTES) {
    throw new Error("Choose an image no larger than 20 MiB.");
  }
  return prepareRecipeImage(file);
}

/** The image as base64, the way import requests send it. */
export function readImageData(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      const data = typeof reader.result === "string" ? reader.result.split(",", 2)[1] : null;
      if (data) {resolve(data);}
      else {reject(new Error("Unable to read that image. Please choose another file."));}
    });
    reader.addEventListener("error", () => reject(new Error("Unable to read that image. Please choose another file.")));
    reader.readAsDataURL(file);
  });
}
