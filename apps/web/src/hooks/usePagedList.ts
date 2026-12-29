"use client";

import { useEffect, useRef, useState } from "react";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

const MAX_LIMIT = 200;

type Page = { nextCursor: string | null };
type Loaded<TPage> = { path: string; pages: TPage[] };
type Options<TPage, TItem> = {
  /** The list address with its filters, but no limit or cursor. */
  path: string;
  pageSize: number;
  isPage: (value: unknown) => value is TPage;
  itemsOf: (page: TPage) => TItem[];
  /** Cached addresses to drop before reloading. */
  cachePrefix: string;
};

function isAbort(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Loads a filtered list a page at a time. While a new filter loads, the previous
 * results stay in place so the screen does not jump.
 */
export function usePagedList<TPage extends Page, TItem extends { id: string }>({
  path, pageSize, isPage, itemsOf, cachePrefix,
}: Options<TPage, TItem>) {
  const pagePath = (limit: number, cursor?: string) =>
    `${path}&limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const firstPath = pagePath(pageSize);
  const [loaded, setLoaded] = useState<Loaded<TPage> | null>(() => {
    const page = peekClientCache(firstPath, isPage);
    return page ? { path, pages: [page] } : null;
  });
  const [isFetched, setIsFetched] = useState(false);
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const [request, setRequest] = useState({ number: 0, limit: pageSize });
  const [moreState, setMoreState] = useState<"idle" | "loading" | "error">("idle");
  const moreController = useRef<AbortController | null>(null);
  const isPageRef = useRef(isPage);

  async function fetchPage(url: string, signal: AbortSignal) {
    const response = await clientFetch(url, { signal });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || !isPageRef.current(payload)) {
      throw new Error("Unable to load this list.");
    }
    return payload;
  }

  useEffect(() => {
    const controller = new AbortController();
    moreController.current?.abort();
    fetchPage(`${path}&limit=${request.limit}`, controller.signal).then((page) => {
      if (!controller.signal.aborted) {
        setLoaded({ path, pages: [page] });
        setIsFetched(true);
        setFailedPath(null);
        setMoreState("idle");
      }
    }).catch((error: unknown) => {
      if (!isAbort(error) && !controller.signal.aborted) {
        setFailedPath(path);
      }
    });
    return () => controller.abort();
  }, [path, request]);

  useEffect(() => () => moreController.current?.abort(), []);

  const lastPage = loaded?.pages.at(-1) ?? null;
  const isCurrent = loaded?.path === path;
  const nextCursor = isCurrent ? lastPage?.nextCursor ?? null : null;

  // A row that changed while paging can appear on two pages. Keep the first copy.
  const items = [...new Map((loaded?.pages ?? []).flatMap(itemsOf).reverse().map((item) => [item.id, item])).values()].reverse();

  function loadMore() {
    if (!nextCursor || moreState === "loading") {
      return;
    }
    const controller = new AbortController();
    moreController.current = controller;
    setMoreState("loading");
    fetchPage(pagePath(pageSize, nextCursor), controller.signal).then((page) => {
      if (!controller.signal.aborted) {
        setLoaded((current) => current?.path === path ? { path, pages: [...current.pages, page] } : current);
        setMoreState("idle");
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setMoreState(isAbort(error) ? "idle" : "error");
      }
    });
  }

  /** Reload everything shown so far, so an edit far down the list keeps its place. */
  function reload() {
    invalidateClientCache([cachePrefix]);
    setFailedPath(null);
    setRequest(({ number }) => ({
      number: number + 1,
      limit: Math.min(MAX_LIMIT, Math.max(pageSize, items.length)),
    }));
  }

  function updatePages(update: (page: TPage) => TPage) {
    setLoaded((current) => current && { ...current, pages: current.pages.map(update) });
  }

  return {
    items,
    /** The newest page, for totals and counts. Null until the first load finishes. */
    latest: lastPage,
    /** False while only a remembered copy is shown. */
    isFetched,
    isRefreshing: Boolean(loaded) && !isCurrent && failedPath !== path,
    hasError: failedPath === path,
    hasMore: nextCursor !== null,
    moreState,
    loadMore,
    reload,
    updatePages,
  };
}
