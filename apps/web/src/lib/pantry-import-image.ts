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
