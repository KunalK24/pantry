import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const attempts = [
  { maxSide: 1600, quality: 0.8 },
  { maxSide: 1200, quality: 0.65 },
  { maxSide: 900, quality: 0.5 },
];

export type PreparedPhoto = { uri: string; data: string; bytes: number };

function decodedBytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return (base64.length / 4) * 3 - padding;
}

async function shrinkPhoto(uri: string, width: number, height: number, sizes: typeof attempts, maxBytes: number): Promise<PreparedPhoto> {
  if (!width || !height) throw new Error("This photo has no usable dimensions. Choose another photo.");

  for (const { maxSide, quality } of sizes) {
    const context = ImageManipulator.manipulate(uri, { maxWidth: maxSide, maxHeight: maxSide });
    const scale = Math.min(1, maxSide / Math.max(width, height));
    if (scale < 1) {
      context.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) });
    }
    const image = await context.renderAsync();
    const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
    if (!result.base64) throw new Error("Could not read the selected photo. Choose another photo.");
    const bytes = decodedBytes(result.base64);
    if (bytes <= maxBytes) return { uri: result.uri, data: result.base64, bytes };
  }

  throw new Error("This photo is too large after resizing. Choose a smaller photo.");
}

export function prepareImportPhoto(uri: string, width: number, height: number): Promise<PreparedPhoto> {
  return shrinkPhoto(uri, width, height, attempts, MAX_IMAGE_BYTES);
}

/** Receipts are tall and narrow with small print, so they start larger. The same sizes as the website. */
const receiptAttempts = [
  { maxSide: 3000, quality: 0.85 },
  { maxSide: 2600, quality: 0.75 },
  { maxSide: 2200, quality: 0.7 },
  { maxSide: 1800, quality: 0.65 },
  { maxSide: 1500, quality: 0.6 },
];

/** One of `count` receipt photos, small enough to send together. */
export function prepareReceiptPhoto(photo: { uri: string; width: number; height: number }, count: number): Promise<PreparedPhoto> {
  return shrinkPhoto(photo.uri, photo.width, photo.height, receiptAttempts, Math.floor(MAX_IMAGE_BYTES / count));
}

/** Shorter side of a profile photo, matching the size the server keeps. */
const PROFILE_PHOTO_SIDE = 512;

export async function prepareProfilePhoto(uri: string, width: number, height: number): Promise<{ data: string; mimeType: "image/jpeg" }> {
  if (!width || !height) throw new Error("This photo has no usable dimensions. Choose another photo.");
  const context = ImageManipulator.manipulate(uri);
  const scale = Math.min(1, PROFILE_PHOTO_SIDE / Math.min(width, height));
  if (scale < 1) context.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!base64) throw new Error("Could not read the selected photo. Choose another photo.");
  return { data: base64, mimeType: "image/jpeg" };
}
