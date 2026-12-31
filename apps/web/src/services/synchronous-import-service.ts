import { AiJobStatus, AiJobType } from "@/generated/prisma/client";
import { createUsageMeter, type UsageMeter } from "@/lib/ai-usage";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { isYoutubeHost } from "@/lib/youtube-video-url";
import type { PantryExtractionInput } from "@/schemas/pantry-item";
import type { ReceiptScanInput } from "@/schemas/receipt";
import type { RecipeInputRequest } from "@/schemas/recipe";
import { recordAiUsage } from "@/services/ai-usage-service";
import { extractPantryItems, PantryImportError } from "@/services/pantry-extraction-service";
import { readReceipt } from "@/services/receipt-scan-service";
import { importRecipe, RecipeImportError } from "@/services/recipe-import-service";

const IMPORT_DEADLINE_MS = 90_000;
const IMAGE_PROVENANCE_TTL_MS = 24 * 60 * 60 * 1000;

export class ImportDeadlineError extends Error {
  constructor() {
    super("Import timed out");
    this.name = "ImportDeadlineError";
  }
}

async function withinDeadline<T>(
  run: (signal: AbortSignal) => Promise<T>,
  requestSignal?: AbortSignal,
): Promise<T> {
  if (requestSignal?.aborted) {
    throw new ImportDeadlineError();
  }
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectAborted: (error: ImportDeadlineError) => void = () => {};
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectAborted = reject;
    timer = setTimeout(() => {
      abortImport();
    }, IMPORT_DEADLINE_MS);
  });
  function abortImport() {
    const error = new ImportDeadlineError();
    controller.abort(error);
    rejectAborted(error);
  }
  requestSignal?.addEventListener("abort", abortImport, { once: true });
  try {
    const result = await Promise.race([run(controller.signal), aborted]);
    if (controller.signal.aborted) {
      throw new ImportDeadlineError();
    }
    return result;
  } finally {
    clearTimeout(timer);
    requestSignal?.removeEventListener("abort", abortImport);
  }
}

function importFailureCode(error: unknown, requestSignal?: AbortSignal) {
  if (requestSignal?.aborted) {
    return "canceled";
  }
  if (error instanceof ImportDeadlineError) {
    return "timeout";
  }
  return error instanceof RecipeImportError || error instanceof PantryImportError ? error.code : "unexpected";
}

/** Records what each import cost and how it ended. The error still reaches the route, which logs unexpected ones in full. */
async function trackImport<T>(
  userId: string,
  fields: { feature: "recipe" | "pantry" | "receipt"; sourceType: string },
  requestSignal: AbortSignal | undefined,
  run: (meter: UsageMeter) => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  const meter = createUsageMeter();
  try {
    const result = await run(meter);
    logger.info("import.succeeded", { ...fields, durationMs: Date.now() - startedAt });
    return result;
  } catch (error) {
    logger.warn("import.failed", {
      ...fields,
      code: importFailureCode(error, requestSignal),
      durationMs: Date.now() - startedAt,
    });
    throw error;
  } finally {
    await recordAiUsage(userId, `${fields.feature}-${fields.sourceType}`, meter.total());
  }
}

export async function importRecipeSynchronously(
  input: RecipeInputRequest,
  userId: string,
  requestSignal?: AbortSignal,
) {
  const sourceType = input.type === "url" && isYoutubeHost(input.url) ? "youtube" : input.type;
  return trackImport(userId, { feature: "recipe", sourceType }, requestSignal, (meter) => withinDeadline(async (signal) => {
    const result = await importRecipe(input, { signal, meter });
    if (signal.aborted) {
      throw new ImportDeadlineError();
    }
    if (result.imageCandidate?.kind !== "source_url") {
      return { ...result, importJobId: null };
    }
    // The image endpoint requires a completed, user-owned import as provenance.
    // Persist only the validated result, never the source image or other input.
    const job = await prisma.aiJob.create({
      data: {
        type: AiJobType.RECIPE_IMPORT,
        status: AiJobStatus.SUCCEEDED,
        sourceType: input.type,
        progressMessage: "complete",
        resultJson: result,
        completedAt: new Date(),
        expiresAt: new Date(Date.now() + IMAGE_PROVENANCE_TTL_MS),
        userId,
      },
      select: { id: true },
    });
    if (signal.aborted) {
      throw new ImportDeadlineError();
    }
    try {
      await prisma.$executeRaw`
        DELETE FROM "AiJob"
        WHERE "id" IN (
          SELECT "id" FROM "AiJob"
          WHERE "status" = 'SUCCEEDED' AND "expiresAt" < CURRENT_TIMESTAMP
          ORDER BY "expiresAt"
          LIMIT 100
        )
      `;
    } catch (error) {
      logger.error("import.cleanup_failed", error);
    }
    return { ...result, importJobId: job.id };
  }, requestSignal));
}

export async function extractPantrySynchronously(
  userId: string,
  input: PantryExtractionInput,
  requestSignal?: AbortSignal,
) {
  return trackImport(userId, { feature: "pantry", sourceType: "image" }, requestSignal, (meter) => withinDeadline(async (signal) => {
    const items = await extractPantryItems(input, { signal, meter });
    if (signal.aborted) {
      throw new ImportDeadlineError();
    }
    return { items };
  }, requestSignal));
}

export async function readReceiptSynchronously(
  userId: string,
  input: ReceiptScanInput,
  requestSignal?: AbortSignal,
) {
  return trackImport(userId, { feature: "receipt", sourceType: "image" }, requestSignal, (meter) =>
    withinDeadline((signal) => readReceipt(userId, input, { signal, meter }), requestSignal));
}
