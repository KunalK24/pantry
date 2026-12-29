import sharp from "sharp";

/** Width and height in pixels. Large enough for the biggest avatar on a high-density screen. */
export const PROFILE_PHOTO_SIZE = 512;
export const PROFILE_PHOTO_MIME = "image/webp";

/** A small, upright, square copy without the photo's metadata, such as where it was taken. Throws if it cannot be read. */
export async function makeProfilePhoto(data: Uint8Array): Promise<Buffer> {
  return sharp(data, { failOn: "error", limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: PROFILE_PHOTO_SIZE, height: PROFILE_PHOTO_SIZE, fit: "cover" })
    .flatten({ background: "#ffffff" })
    .webp({ quality: 80 })
    .toBuffer();
}
