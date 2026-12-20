import "dotenv/config";

import { pathToFileURL } from "node:url";

import { prisma } from "@/lib/prisma";
import { isWorthStoring, makeRecipeThumbnail } from "@/lib/recipe-thumbnail";

const BATCH_SIZE = 20;

/**
 * Makes the small copy for photos saved before thumbnails existed. Safe to run again:
 * it only touches photos without one, and keeps each photo's version so cached copies stay valid.
 */
async function run() {
  let made = 0;
  let failed = 0;
  let skipped = 0;
  let after: string | undefined;
  while (true) {
    const batch = await prisma.recipeImage.findMany({
      // Rows updated in the last batch no longer match, so page by ID rather than by a cursor row.
      where: { thumbnail: null, ...(after ? { recipeId: { gt: after } } : {}) },
      orderBy: { recipeId: "asc" },
      take: BATCH_SIZE,
      select: { recipeId: true, data: true, updatedAt: true },
    });
    if (batch.length === 0) {
      break;
    }
    for (const image of batch) {
      try {
        const thumbnail = await makeRecipeThumbnail(image.data);
        if (!isWorthStoring(thumbnail, image.data)) {
          skipped += 1;
          continue;
        }
        // Only if the photo has not been replaced since it was read.
        const { count } = await prisma.recipeImage.updateMany({
          where: { recipeId: image.recipeId, updatedAt: image.updatedAt, thumbnail: null },
          data: { thumbnail: Uint8Array.from(thumbnail), updatedAt: image.updatedAt },
        });
        made += count;
      } catch (error) {
        failed += 1;
        console.warn(`Could not make a thumbnail for recipe ${image.recipeId}:`, error instanceof Error ? error.message : error);
      }
    }
    after = batch.at(-1)?.recipeId;
  }
  const photos = (count: number) => `${count} ${count === 1 ? "photo" : "photos"}`;
  console.log([
    `Made ${made} ${made === 1 ? "thumbnail" : "thumbnails"}.`,
    skipped ? `${photos(skipped)} already small, served as they are.` : null,
    failed ? `${photos(failed)} could not be read and are still served in full.` : null,
  ].filter(Boolean).join(" "));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().then(() => process.exit(0), (error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
