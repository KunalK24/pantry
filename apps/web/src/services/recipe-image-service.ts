import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";
import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { recipeImageFields, recipeImageVersion } from "@/lib/recipe-image-version";
import { isWorthStoring, makeRecipeThumbnail, THUMBNAIL_MIME, withoutPhotoMetadata } from "@/lib/recipe-thumbnail";
import { RecipeNotFoundError } from "@/services/recipe-service";
import { sharedWith } from "@/services/friend-service";

const mimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type RecipeImageMime = (typeof mimeTypes)[number];

export class RecipeImageError extends Error {
  constructor(public readonly code: "invalid_image" | "too_large") {
    super(code);
  }
}

export function validateImage(data: Buffer, mimeType: string): RecipeImageMime {
  if (data.length > MAX_IMAGE_BYTES) {throw new RecipeImageError("too_large");}
  const type = mimeType.split(";")[0].trim().toLowerCase();
  if (!mimeTypes.includes(type as RecipeImageMime)) {throw new RecipeImageError("invalid_image");}
  const valid = type === "image/jpeg"
    ? data.length >= 4 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
    : type === "image/png"
      ? data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP";
  if (!valid) {throw new RecipeImageError("invalid_image");}
  return type as RecipeImageMime;
}

async function ownedRecipe(userId: string, recipeId: string) {
  const recipe = await prisma.recipe.findFirst({ where: { id: recipeId, userId, ...notHeld }, select: { id: true } });
  if (!recipe) {throw new RecipeNotFoundError(recipeId);}
}

/** Photos of your own recipes, and of friends' shared ones unless the photo belongs to the site they imported from. */
const visibleImage = (userId: string) => ({
  OR: [{ recipe: { userId, ...notHeld } }, { isFromSource: false, recipe: sharedWith(userId) }],
}) satisfies Prisma.RecipeImageWhereInput;

/** The current photo version, read without loading the photo itself. */
export async function getRecipeImageVersion(userId: string, recipeId: string) {
  const image = await prisma.recipeImage.findFirst({ where: { recipeId, ...visibleImage(userId) }, select: { updatedAt: true } });
  return image ? recipeImageVersion(image.updatedAt) : null;
}

export type RecipeImageSize = "full" | "thumb";

/** The photo, or its small copy. A photo saved before thumbnails existed is served in full. */
export async function getRecipeImage(userId: string, recipeId: string, size: RecipeImageSize = "full") {
  const where = { recipeId, ...visibleImage(userId) };
  const version = (image: { updatedAt: Date }) => recipeImageVersion(image.updatedAt);
  if (size === "thumb") {
    const image = await prisma.recipeImage.findFirst({ where, select: { thumbnail: true, updatedAt: true } });
    if (image?.thumbnail) {
      return { data: image.thumbnail, mimeType: THUMBNAIL_MIME, version: version(image) };
    }
  }
  const image = await prisma.recipeImage.findFirst({ where, select: { data: true, mimeType: true, updatedAt: true, recipe: { select: { userId: true } } } });
  if (!image) {return null;}
  const data = image.recipe.userId === userId ? image.data : await withoutPhotoMetadata(image.data);
  return { data, mimeType: image.mimeType, version: version(image) };
}

export async function saveRecipeImage(userId: string, recipeId: string, data: Buffer, mimeType: string) {
  const type = validateImage(data, mimeType);
  await ownedRecipe(userId, recipeId);
  const copy = await makeRecipeThumbnail(data).catch(() => {
    throw new RecipeImageError("invalid_image");
  });
  // Without a copy, lists are sent the original, which is already small.
  const thumbnail = isWorthStoring(copy, data) ? Uint8Array.from(copy) : null;
  const image = await prisma.recipeImage.upsert({
    where: { recipeId },
    create: { recipeId, data: Uint8Array.from(data), mimeType: type, thumbnail, isFromSource: false },
    update: { data: Uint8Array.from(data), mimeType: type, thumbnail, isFromSource: false },
    select: { updatedAt: true },
  });
  return recipeImageFields({ id: recipeId, image });
}

export async function deleteRecipeImage(userId: string, recipeId: string) {
  await ownedRecipe(userId, recipeId);
  await prisma.recipeImage.deleteMany({ where: { recipeId } });
}
