import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_BYTES } from "@/lib/image-upload";

const { findRecipe, upsertImage } = vi.hoisted(() => ({ findRecipe: vi.fn(), upsertImage: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { recipe: { findFirst: findRecipe }, recipeImage: { upsert: upsertImage } } }));
vi.mock("@/services/recipe-service", () => ({ RecipeNotFoundError: class RecipeNotFoundError extends Error {} }));

import { RecipeImageError, saveRecipeImage, validateImage } from "./recipe-image-service";

const userId = "cm12345678901234567890123";
const recipeId = "cm22345678901234567890123";
const jpeg = await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#c0503a" } }).jpeg().toBuffer();
/** Detail that does not compress away, like a real photo. */
function noisyPixels(width: number, height: number) {
  const pixels = Buffer.alloc(width * height * 3);
  for (let index = 0; index < pixels.length; index++) {pixels[index] = (index * 7919 + (index >> 9) * 31) % 251;}
  return sharp(pixels, { raw: { width, height, channels: 3 } });
}

beforeEach(() => {
  vi.clearAllMocks();
  findRecipe.mockResolvedValue({ id: recipeId });
  upsertImage.mockResolvedValue({ updatedAt: new Date(36) });
});

describe("recipe image validation", () => {
  it("accepts supported image signatures", () => {
    expect(validateImage(jpeg, "image/jpeg")).toBe("image/jpeg");
    expect(validateImage(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png")).toBe("image/png");
    expect(validateImage(Buffer.from("RIFF0000WEBP"), "image/webp")).toBe("image/webp");
  });

  it("rejects oversized and mislabeled data", () => {
    const atLimit = Buffer.alloc(MAX_IMAGE_BYTES);
    jpeg.copy(atLimit);
    expect(validateImage(atLimit, "image/jpeg")).toBe("image/jpeg");
    expect(() => validateImage(Buffer.alloc(MAX_IMAGE_BYTES + 1), "image/jpeg")).toThrowError(RecipeImageError);
    expect(() => validateImage(Buffer.from("not an image"), "image/png")).toThrowError(RecipeImageError);
  });
});

describe("recipe photo storage", () => {
  it("does not store a photo for a recipe the user does not own", async () => {
    findRecipe.mockResolvedValue(null);
    await expect(saveRecipeImage(userId, recipeId, jpeg, "image/jpeg")).rejects.toThrow();
    expect(findRecipe).toHaveBeenCalledWith({ where: { id: recipeId, userId, holds: { none: {} } }, select: { id: true } });
    expect(upsertImage).not.toHaveBeenCalled();
  });

  it("marks an upload as the user's own, even when it replaces an old website photo", async () => {
    const stored = { data: Uint8Array.from(jpeg), mimeType: "image/jpeg", thumbnail: expect.any(Uint8Array), isFromSource: false };
    await expect(saveRecipeImage(userId, recipeId, jpeg, "image/jpeg"))
      .resolves.toEqual({ imageUrl: `/api/recipes/${recipeId}/image`, imageVersion: "10" });
    expect(upsertImage).toHaveBeenCalledWith({
      where: { recipeId }, create: { recipeId, ...stored }, update: stored, select: { updatedAt: true },
    });
  });
});

describe("recipe photo thumbnails", () => {
  it("stores a small WebP copy next to the photo", async () => {
    await saveRecipeImage(userId, recipeId, jpeg, "image/jpeg");
    const { thumbnail } = upsertImage.mock.calls[0][0].create;
    const metadata = await sharp(thumbnail).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 640, height: 360 });
    expect(thumbnail.length).toBeLessThan(jpeg.length);
  });

  it("keeps no copy of a photo that is already small", async () => {
    const small = await noisyPixels(300, 400).jpeg({ quality: 40 }).toBuffer();
    await saveRecipeImage(userId, recipeId, small, "image/jpeg");
    expect(upsertImage.mock.calls[0][0].create.thumbnail).toBeNull();
  });

  it("does not enlarge a small photo whose copy is still worth keeping", async () => {
    const small = await noisyPixels(300, 400).jpeg({ quality: 95 }).toBuffer();
    await saveRecipeImage(userId, recipeId, small, "image/jpeg");
    expect(await sharp(upsertImage.mock.calls[0][0].create.thumbnail).metadata()).toMatchObject({ width: 300, height: 400 });
  });

  it("turns a photo upright from its camera orientation", async () => {
    // Orientation 6 means the camera was turned a quarter, so the stored pixels are sideways.
    const sideways = await sharp({ create: { width: 800, height: 400, channels: 3, background: "#000" } })
      .jpeg().withMetadata({ orientation: 6 }).toBuffer();
    await saveRecipeImage(userId, recipeId, sideways, "image/jpeg");
    expect(await sharp(upsertImage.mock.calls[0][0].create.thumbnail).metadata()).toMatchObject({ width: 320, height: 640 });
  });

  it("rejects a file that only starts like a photo, without storing it", async () => {
    await expect(saveRecipeImage(userId, recipeId, Buffer.from([0xff, 0xd8, 0xff, 0x00]), "image/jpeg"))
      .rejects.toMatchObject({ code: "invalid_image" });
    expect(upsertImage).not.toHaveBeenCalled();
  });
});
