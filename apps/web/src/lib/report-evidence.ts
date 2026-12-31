import type { Prisma } from "@/generated/prisma/client";

export const PHOTO_DAYS_AFTER_CLOSING = 90;

/** Leaves out saved copies hidden while a report is locked as evidence. Their owners can’t see, change or delete them. */
export const notHeld = { holds: { none: {} } } satisfies Prisma.RecipeWhereInput;

/** Photos from reports closed long enough ago, unless the report is locked as evidence. */
export const expiredReportPhotos = () => ({
  report: { heldAt: null, closedAt: { lt: new Date(Date.now() - PHOTO_DAYS_AFTER_CLOSING * 24 * 60 * 60 * 1000) } },
}) satisfies Prisma.ReportPhotoWhereInput;
