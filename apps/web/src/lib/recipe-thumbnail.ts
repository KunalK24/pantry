import sharp from "sharp";

/** Longest side, in pixels. Large enough for a card on a high-density screen. */
export const THUMBNAIL_SIZE = 640;
export const THUMBNAIL_MIME = "image/webp";

/** A small copy of a photo, upright and without its metadata. Throws if the photo cannot be read. */
export async function makeRecipeThumbnail(data: Uint8Array): Promise<Buffer> {
  return sharp(data, { failOn: "error", limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();
}

/** A photo that is already small is served as it is, so its copy is not kept. */
export function isWorthStoring(thumbnail: Uint8Array, original: Uint8Array): boolean {
  return thumbnail.length < original.length * 0.8;
}

/** The same photo without hidden details, such as where it was taken. For photos that leave their owner's account. */
export async function withoutPhotoMetadata(data: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  return Uint8Array.from(await sharp(data, { failOn: "error", limitInputPixels: 50_000_000 }).rotate().toBuffer());
}
