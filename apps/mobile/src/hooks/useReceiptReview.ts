import {
  changeReceiptRow, isReceiptMatches, isReceiptSaveResult, matchesForRows, receiptMatchRequest, receiptRowError, receiptRows, receiptSaveRequest,
  receiptText, type ReceiptMatches, type ReceiptRow, type ReceiptSaveResult, type ReceiptScan,
} from "@pantry/shared/receipt";
import { useEffect, useRef, useState } from "react";

import { ApiError, postJson } from "@/api/client";
import { localDateKey } from "@/recipes/cooking";

const LOOKUP_DELAY_MS = 500;
const SAVE_TIMEOUT_MS = 30_000;
type MatchRequest = ReturnType<typeof receiptMatchRequest>;

/** Tells one scan from another. The server only needs it to be different each time, not secret. */
function newScanId(): string {
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

/** The lines of one scanned receipt while someone checks them. They stay until they are saved. */
export function useReceiptReview({ token, groceryListId, onSaved, onUnauthorized }: {
  token: string; groceryListId?: string; onSaved: (result: ReceiptSaveResult) => void; onUnauthorized: () => void;
}) {
  const [scan, setScan] = useState<{ id: string; store: string | null } | null>(null);
  const [rows, setRows] = useState<ReceiptRow[]>([]);
  const [found, setFound] = useState<{ asked: MatchRequest; matches: ReceiptMatches } | null>(null);
  const [isTickingOff, setIsTickingOff] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const lookedUpRef = useRef(false);

  const request = receiptMatchRequest(rows, groceryListId);
  const requestKey = scan ? JSON.stringify(request) : null;
  const matches = matchesForRows(found?.matches ?? null, found?.asked ?? null, request);

  useEffect(() => {
    if (!requestKey) return;
    const asked = JSON.parse(requestKey) as MatchRequest;
    let isCurrent = true;
    const timer = setTimeout(() => {
      lookedUpRef.current = true;
      // Matches are a help, not a need: without them every line is added as a new item.
      postJson("/api/receipt-scans/matches", asked, isReceiptMatches, token)
        .then((next) => { if (isCurrent) setFound({ asked, matches: next }); }).catch(() => undefined);
    }, lookedUpRef.current ? LOOKUP_DELAY_MS : 0);
    return () => { isCurrent = false; clearTimeout(timer); };
  }, [requestKey, token]);

  function start(next: ReceiptScan) {
    lookedUpRef.current = false;
    setScan({ id: newScanId(), store: next.store });
    setRows(receiptRows(next));
    setFound(null);
    setIsTickingOff(true);
    setShowErrors(false);
    setError(null);
  }

  function reset() {
    setScan(null);
    setRows([]);
    setFound(null);
    setError(null);
  }

  function change(id: number, update: Partial<ReceiptRow>) {
    setRows((current) => current.map((row) => row.id === id ? changeReceiptRow(row, update) : row));
    setError(null);
  }

  async function save() {
    if (!scan || savingRef.current) return;
    const selected = rows.filter((row) => row.selected);
    if (!selected.length) { setError(receiptText.nothingSelected); return; }
    if (selected.some((row) => receiptRowError(row))) {
      setShowErrors(true);
      setError(receiptText.needsFixing);
      return;
    }
    savingRef.current = true;
    setIsSaving(true);
    setError(null);
    try {
      // An edit made a moment ago may not have been looked up yet.
      const isCurrent = found !== null && JSON.stringify(found.asked) === requestKey;
      const latest = isCurrent ? found.matches
        : await postJson("/api/receipt-scans/matches", request, isReceiptMatches, token).catch(() => matches);
      const result = await postJson("/api/pantry-items/from-receipt", receiptSaveRequest({
        scanId: scan.id, store: scan.store, rows, matches: latest, isTickingOff, today: localDateKey(new Date()),
      }), isReceiptSaveResult, token, SAVE_TIMEOUT_MS);
      reset();
      onSaved(result);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      // The content filter names the words to change.
      setError(caught instanceof ApiError && caught.status === 422 ? caught.message : receiptText.saveFailed);
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return {
    isReviewing: scan !== null, store: scan?.store ?? null, rows, matches, isTickingOff, setIsTickingOff,
    showErrors, error, isSaving, start, reset, change, save,
  };
}

export type ReceiptReview = ReturnType<typeof useReceiptReview>;
