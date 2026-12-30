import { MAX_STAPLE_NAME } from "@pantry/shared/staples";
import { z } from "zod";

export const stapleInputSchema = z.object({
  name: z.string()
    .transform((value) => value.trim().replace(/\s+/gu, " "))
    .pipe(z.string().min(1).max(MAX_STAPLE_NAME).regex(/\p{L}/u, "Expected a name with letters")),
});

export const stapleIdSchema = z.cuid();
