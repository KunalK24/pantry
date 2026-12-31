"use client";

import {
  changeReceiptRow, matchesForRows, receiptMatchRequest, receiptRowError, receiptRows, receiptSaveRequest, receiptText,
  type ReceiptMatches, type ReceiptRow, type ReceiptSaveResult, type ReceiptScan,
} from "@pantry/shared/receipt";
import { useEffect, useRef, useState } from "react";

import { findReceiptMatches, ReceiptBlockedError, saveReceipt } from "@/lib/receipt-api";
import { formatLocalDate } from "@/lib/week";

const LOOKUP_DELAY_MS = 500;
type MatchRequest = ReturnType<typeof receiptMatchRequest>;

/** The lines of one scanned receipt while someone checks them. They stay until they are saved. */
export function useReceiptReview(groceryListId: string | undefined, onSaved: (result: ReceiptSaveResult) => void) {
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
    if (!requestKey) { return; }
    const asked = JSON.parse(requestKey) as MatchRequest;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      lookedUpRef.current = true;
      // Matches are a help, not a need: without them every line is added as a new item.
      findReceiptMatches(asked, controller.signal).then((next) => setFound({ asked, matches: next })).catch(() => undefined);
    }, lookedUpRef.current ? LOOKUP_DELAY_MS : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [requestKey]);

  function start(next: ReceiptScan) {
    lookedUpRef.current = false;
    setScan({ id: crypto.randomUUID(), store: next.store });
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
    if (!scan || savingRef.current) { return; }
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
        : await findReceiptMatches(request, new AbortController().signal).catch(() => matches);
      const result = await saveReceipt(receiptSaveRequest({
        scanId: scan.id, store: scan.store, rows, matches: latest, isTickingOff, today: formatLocalDate(new Date()),
      }));
      reset();
      onSaved(result);
    } catch (caught) {
      setError(caught instanceof ReceiptBlockedError ? caught.message : receiptText.saveFailed);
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
