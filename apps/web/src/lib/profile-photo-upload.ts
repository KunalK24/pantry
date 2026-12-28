import type { ProfilePhotoInput } from "@/schemas/auth";
import { readImageData } from "@/lib/pantry-import-image";
import { MAX_RECIPE_SOURCE_BYTES } from "@/lib/recipe-import-image";

/** Width and height sent to the server, matching the size it keeps. */
const UPLOAD_SIZE = 512;

/** Cuts the middle square out of a photo and shrinks it, ready to send as a profile photo. */
export async function prepareProfilePhoto(file: File): Promise<ProfilePhotoInput> {
  if (file.size > MAX_RECIPE_SOURCE_BYTES) {
    throw new Error("Choose a photo no larger than 20 MB.");
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That photo couldn’t be opened. Choose a JPEG, PNG or WebP photo.");
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("This browser couldn’t prepare that photo.");
    }
    const side = Math.min(bitmap.width, bitmap.height);
    canvas.width = Math.min(UPLOAD_SIZE, side);
    canvas.height = canvas.width;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
      0, 0, canvas.width, canvas.height,
    );
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) {
      throw new Error("This browser couldn’t prepare that photo.");
    }
    return {
      data: await readImageData(new File([blob], "profile.jpg", { type: "image/jpeg" })),
      mimeType: "image/jpeg",
    };
  } finally {
    bitmap.close();
  }
}
