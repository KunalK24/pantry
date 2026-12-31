import {
  isReceiptMatches, isReceiptSaveResult, isReceiptScanResponse, receiptText,
  type receiptMatchRequest, type ReceiptMatches, type ReceiptSaveResult, type receiptSaveRequest, type ReceiptScan,
} from "@pantry/shared/receipt";
import { z } from "zod";

import { clientFetch } from "@/lib/client-cache";
import { readImageData } from "@/lib/pantry-import-image";
import { prepareReceiptPhoto } from "@/lib/recipe-import-image";

const READ_TIMEOUT_MS = 100_000;
const SAVE_TIMEOUT_MS = 30_000;
/** The receipt has words Pantry does not allow. The message says which, and can be shown as it is. */
export class ReceiptBlockedError extends Error {}
const errorSchema = z.object({ error: z.string() });

async function post<T>(path: string, body: unknown, isResponse: (value: unknown) => value is T, {
  signal, timeoutMs, timeoutText, fallback,
}: { signal?: AbortSignal; timeoutMs: number; timeoutText: string; fallback: string }): Promise<T> {
  const deadline = AbortSignal.timeout(timeoutMs);
  let response: Response;
  let payload: unknown;
  try {
    response = await clientFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    payload = await response.json().catch(() => null);
  } catch {
    throw new Error(deadline.aborted ? timeoutText : "Unable to reach the server. Please try again.");
  }
  if (!response.ok) {
    const failure = errorSchema.safeParse(payload);
    if (failure.success && response.status === 422) {
      throw new ReceiptBlockedError(failure.data.error);
    }
    throw new Error(failure.success && response.status < 500 ? failure.data.error : fallback);
  }
  if (!isResponse(payload)) {
    throw new Error(fallback);
  }
  return payload;
}

/** Reads the photos of one receipt, top to bottom. Throws an error whose message can be shown. */
export async function scanReceipt(photos: File[], signal: AbortSignal): Promise<ReceiptScan> {
  const images = await Promise.all(photos.map(async (photo) => {
    const prepared = await prepareReceiptPhoto(photo, photos.length);
    return { mimeType: prepared.type, data: await readImageData(prepared) };
  }));
  const { scan } = await post("/api/receipt-scans", { images }, isReceiptScanResponse, {
    signal, timeoutMs: READ_TIMEOUT_MS, timeoutText: "Reading the receipt took too long. Please try again.",
    fallback: "Unable to read this receipt. Please try again.",
  });
  return scan;
}

export function findReceiptMatches(request: ReturnType<typeof receiptMatchRequest>, signal: AbortSignal): Promise<ReceiptMatches> {
  return post("/api/receipt-scans/matches", request, isReceiptMatches, {
    signal, timeoutMs: SAVE_TIMEOUT_MS, timeoutText: "Unable to check your pantry.", fallback: "Unable to check your pantry.",
  });
}

export function saveReceipt(request: ReturnType<typeof receiptSaveRequest>): Promise<ReceiptSaveResult> {
  return post("/api/pantry-items/from-receipt", request, isReceiptSaveResult, {
    timeoutMs: SAVE_TIMEOUT_MS, timeoutText: receiptText.saveFailed, fallback: receiptText.saveFailed,
  });
}
