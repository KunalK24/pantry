import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, getJson, peekJson } from "@/api/client";

const MAX_LIMIT = 200;
const FRESH_MS = 2 * 60 * 1000;

type Page = { nextCursor: string | null };
type Loaded<TPage> = { path: string; pages: TPage[] };

/** Follows a value once it has stopped changing, so typing does not send a request per key. */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timeout = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);
  return settled;
}

/**
 * Loads a filtered list a page at a time, and refreshes it when the screen is shown again.
 * `path` holds the filters, without a limit or cursor. The previous results stay while a new filter loads.
 */
export function usePagedList<TPage extends Page, TItem extends { id: string }>({ path, pageSize, isPage, itemsOf, token, onUnauthorized, enabled = true }: {
  path: `/${string}`;
  pageSize: number;
  isPage: (value: unknown) => value is TPage;
  itemsOf: (page: TPage) => TItem[];
  token: string;
  onUnauthorized: () => void;
  enabled?: boolean;
}) {
  const [loaded, setLoaded] = useState<Loaded<TPage> | null>(() => {
    const page = peekJson(`${path}&limit=${pageSize}`, isPage, token);
    return page ? { path, pages: [page] } : null;
  });
  const [isFetched, setIsFetched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(loaded);
  const lastRequest = useRef<{ path: `/${string}`; at: number } | null>(null);
  // Counts first-page loads, so a slow answer for an old filter is ignored.
  const generation = useRef(0);

  function commit(next: Loaded<TPage>) {
    loadedRef.current = next;
    setLoaded(next);
  }

  const load = useCallback(async (force: boolean) => {
    const current = loadedRef.current?.path === path ? loadedRef.current : null;
    const last = lastRequest.current;
    if (!force && current && last && Date.now() - last.at < FRESH_MS && peekJson(last.path, isPage, token)) return;
    // Reload as much as was shown, so coming back keeps its place in the list.
    const shown = current?.pages.reduce((count, page) => count + itemsOf(page).length, 0) ?? 0;
    const requestPath = `${path}&limit=${Math.min(MAX_LIMIT, Math.max(pageSize, shown))}` as const;
    const request = generation.current += 1;
    setLoading(true);
    setLoadingMore(false);
    try {
      const page = await getJson(requestPath, isPage, token, force);
      if (request !== generation.current) return;
      lastRequest.current = { path: requestPath, at: Date.now() };
      loadedRef.current = { path, pages: [page] };
      setLoaded(loadedRef.current);
      setIsFetched(true);
      setError(null);
    } catch (caught) {
      if (request !== generation.current) return;
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to load this list.");
    }
    setLoading(false);
  }, [isPage, itemsOf, onUnauthorized, pageSize, path, token]);

  useFocusEffect(useCallback(() => {
    if (enabled) void load(false);
    return () => { generation.current += 1; setLoading(false); setRefreshing(false); };
  }, [enabled, load]));

  async function pullToRefresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  async function loadMore() {
    const current = loadedRef.current;
    const cursor = current?.pages.at(-1)?.nextCursor;
    if (!current || current.path !== path || !cursor || loading || loadingMore) return;
    const request = generation.current;
    setLoadingMore(true);
    try {
      const page = await getJson(`${path}&limit=${pageSize}&cursor=${encodeURIComponent(cursor)}`, isPage, token);
      if (request !== generation.current) return;
      commit({ path, pages: [...(loadedRef.current?.pages ?? []), page] });
      setError(null);
    } catch (caught) {
      if (request !== generation.current) return;
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setError(caught instanceof Error ? caught.message : "More could not be loaded.");
    }
    setLoadingMore(false);
  }

  function updatePages(update: (page: TPage) => TPage) {
    const current = loadedRef.current;
    if (current) commit({ ...current, pages: current.pages.map(update) });
  }

  // A row that changed while paging can appear on two pages. Keep the first copy.
  const seen = new Set<string>();
  const items = (loaded?.pages ?? []).flatMap(itemsOf).filter(({ id }) => !seen.has(id) && Boolean(seen.add(id)));

  return {
    items,
    /** The newest page, for totals and counts. Null until the first load finishes. */
    latest: loaded?.pages.at(-1) ?? null,
    /** False while only a remembered copy is shown. */
    isFetched,
    /** True while the shown items belong to the previous filter. */
    isStale: loaded !== null && loaded.path !== path,
    loading: loading || (enabled && loaded === null && error === null),
    loadingMore,
    error,
    refresh: () => load(true),
    /**
     * True only while a pull is being answered. iOS leaves its spinner's empty space above the list
     * when a load the user did not ask for turns this on, such as the one on returning to a tab.
     */
    refreshing,
    pullToRefresh,
    loadMore,
    updatePages,
  };
}
