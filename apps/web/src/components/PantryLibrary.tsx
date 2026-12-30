"use client";

import { clientFetch } from "@/lib/client-cache";

import { shelfArt } from "@pantry/shared/food-art";
import { isPantryPage, pantryLocations, type PantryItem, type PantryPage } from "@pantry/shared/pantry";
import { receiptText } from "@pantry/shared/receipt";
import { useEffect, useMemo, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import CreatePantryItemDialog from "@/components/CreatePantryItemDialog";
import EditPantryItemDialog from "@/components/EditPantryItemDialog";
import LoadMore from "@/components/LoadMore";
import { EmptyShelf, Plank, ScaledFoodRow } from "@/components/Shelf";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagedList } from "@/hooks/usePagedList";
import { formatPantryItemDescription } from "@/lib/pantry-item-display";

const PAGE_SIZE = 50;

const itemsOf = (page: PantryPage) => page.items;

function localDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function expirationLabel(expiresOn: string) {
  const [year, month, day] = expiresOn.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(year, month - 1, day));
}

type PantryLibraryProps = {
  onImportRequested?: () => void;
  onReceiptRequested?: () => void;
  onPantryItemCreated?: () => void;
  refreshSignal?: number;
};

export default function PantryLibrary({
  onImportRequested,
  onReceiptRequested,
  onPantryItemCreated,
  refreshSignal = 0,
}: PantryLibraryProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<PantryItem | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  // "" is every location, and null is items without one.
  const [selectedLocation, setSelectedLocation] = useState<string | null>("");
  const [selectedExpiration, setSelectedExpiration] = useState<
    "expired" | "soon" | null
  >(null);
  const today = new Date();
  const todayKey = localDateKey(today);
  const expiringSoonEndKey = localDateKey(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3),
  );
  const settledQuery = useDebouncedValue(searchQuery.trim());
  const path = [
    `/api/pantry-items?view=page&today=${todayKey}`,
    settledQuery && `q=${encodeURIComponent(settledQuery)}`,
    selectedLocation === null ? "noLocation=true" : selectedLocation && `location=${encodeURIComponent(selectedLocation)}`,
    selectedExpiration && `expiry=${selectedExpiration}`,
  ].filter(Boolean).join("&");
  const list = usePagedList({ path, pageSize: PAGE_SIZE, isPage: isPantryPage, itemsOf, cachePrefix: "/api/pantry-items" });
  const { items, latest, reload } = list;
  const groupedItems = useMemo(() => {
    const groups = new Map<string, PantryItem[]>();
    for (const item of items) {
      const location = item.location ?? "";
      groups.set(location, [...(groups.get(location) ?? []), item]);
    }
    return [...groups];
  }, [items]);

  const reloadRef = useRef(reload);
  const seenSignalRef = useRef(refreshSignal);
  useEffect(() => { reloadRef.current = reload; });
  useEffect(() => {
    if (seenSignalRef.current !== refreshSignal) {
      seenSignalRef.current = refreshSignal;
      reloadRef.current();
    }
  }, [refreshSignal]);

  async function handleDeletePantryItem(item: PantryItem) {
    if (deletingId !== null) {
      return;
    }

    const confirmed = window.confirm(`Delete ${item.name} from your pantry?`);
    if (!confirmed) {
      return;
    }

    setDeletingId(item.id);
    setDeleteError(null);

    try {
      const response = await clientFetch(`/api/pantry-items/${item.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);

        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Unable to delete the pantry item.";

        throw new Error(message);
      }

      // Take the item out at once, then refresh the counts beside the list.
      list.updatePages((page) => ({ ...page, items: page.items.filter(({ id }) => id !== item.id) }));
      reload();
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "Unable to delete the pantry item.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (list.hasError) {
    return (
      <div className="space-y-4 border-y border-red-200 py-5" role="alert">
        <p className="text-sm font-semibold text-red-800">Unable to load your pantry. Please try again.</p>
        <button
          className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
          onClick={reload}
          type="button"
        >
          Try again
        </button>
      </div>
    );
  }

  if (latest === null) {
    return (
      <p
        className="pantry-loading"
        role="status"
      >
        Loading pantry...
      </p>
    );
  }

  const unlocatedCount = latest.counts.total - Object.values(latest.counts.byLocation).reduce((sum, count) => sum + count, 0);
  // The selected filter is always listed, so it does not vanish with its last item.
  const customLocations = [...new Set([...Object.keys(latest.counts.byLocation), selectedLocation ?? ""])]
    .filter((location) => location && !pantryLocations.some((known) => known === location))
    .sort((left, right) => left.localeCompare(right));
  const locationFilters = ["", ...pantryLocations, ...customLocations, ...(unlocatedCount > 0 || selectedLocation === null ? [null] : [])];

  return (
    <>
      <div className="grid gap-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <aside aria-label="Pantry filters" className="min-w-0 rounded-[1.75rem] border border-[#e5e1d8] bg-white p-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
          <label className="sr-only text-xs font-bold uppercase tracking-[0.16em] text-[#69766c] lg:not-sr-only" htmlFor="pantry-search">
            Search pantry
          </label>
          <input
            className="h-12 w-full rounded-full border border-[#cfc9ba] bg-white px-5 text-base font-semibold sm:text-sm lg:mt-3 text-[#1c2c24] outline-none placeholder:text-[#69766c] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20"
            id="pantry-search"
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Find Ingredients"
            type="search"
            value={searchQuery}
          />

          <div className="mt-3 lg:mt-6 lg:border-t lg:border-[#e8e9e1] lg:pt-5" role="group" aria-label="Filter by location">
            <h2 className="hidden text-xs font-bold uppercase tracking-[0.16em] text-[#69766c] lg:block">Locations</h2>
            {/* Below the two-column layout the filters are a sideways-scrolling row of chips. */}
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:mt-3 lg:block lg:space-y-1 lg:overflow-visible lg:px-0 lg:pb-0">
              {locationFilters.map((pantryLocation) => (
                <button
                  aria-pressed={selectedLocation === pantryLocation}
                  className={`flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-full px-4 py-2 text-left text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] lg:w-full lg:px-4 lg:whitespace-normal ${selectedLocation === pantryLocation ? "bg-[#1d4435] font-bold text-[#fff4df]" : "bg-[#f5f6f1] text-[#526258] hover:bg-[#edeee6] lg:bg-transparent lg:hover:bg-[#f5f6f1]"}`}
                  key={JSON.stringify(pantryLocation)}
                  onClick={() => setSelectedLocation(pantryLocation)}
                  type="button"
                >
                  <span className="min-w-0 max-lg:max-w-60 max-lg:truncate lg:[overflow-wrap:anywhere]">{pantryLocation === null ? "No location" : pantryLocation || "All items"}</span>
                  <span className={`shrink-0 text-xs ${selectedLocation === pantryLocation ? "" : "text-[#69766c]"}`}>
                    {pantryLocation === null ? unlocatedCount : pantryLocation ? latest.counts.byLocation[pantryLocation] ?? 0 : latest.counts.total}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <section aria-labelledby="pantry-expiration-heading" className="mt-2 grid grid-cols-2 gap-2 lg:mt-6 lg:block lg:border-t lg:border-[#e8e9e1] lg:pt-5">
            <h2 className="sr-only text-xs font-bold uppercase tracking-[0.16em] text-[#69766c] lg:not-sr-only" id="pantry-expiration-heading">
              Expiration
            </h2>
            <button
              aria-pressed={selectedExpiration === "expired"}
              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-full border border-[#f0dcd5] px-4 py-2 text-left text-sm font-semibold text-[#9b4f40] transition-colors hover:bg-red-50 lg:mt-3 lg:border-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] ${selectedExpiration === "expired" ? "bg-red-50" : ""}`}
              onClick={() => setSelectedExpiration((current) => current === "expired" ? null : "expired")}
              type="button"
            >
              <span>Expired</span>
              <span>{latest.counts.expired}</span>
            </button>
            <button
              aria-pressed={selectedExpiration === "soon"}
              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-full border border-[#f0e3cb] px-4 py-2 text-left text-sm font-semibold text-[#71502b] transition-colors hover:bg-[#fff7e9] lg:mt-1 lg:border-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#71502b] ${selectedExpiration === "soon" ? "bg-[#fff7e9]" : ""}`}
              onClick={() => setSelectedExpiration((current) => current === "soon" ? null : "soon")}
              type="button"
            >
              <span><span className="lg:hidden">Expiring soon</span><span className="hidden lg:inline">Expiring in 3 days</span></span>
              <span>{latest.counts.expiringSoon}</span>
            </button>
          </section>
        </aside>
        <div className="min-w-0">
          {deleteError ? (
            <p
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
              role="alert"
            >
              {deleteError}
            </p>
          ) : null}
          {latest.counts.total === 0 ? (
            <EmptyShelf foods={["beans", "oil", "pasta"]} title="Your pantry is ready.">
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6f7a71]">
                Your pantry is empty. Scan a receipt, import a photo of your groceries, or add an ingredient you have on hand.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <CreatePantryItemDialog
                  onPantryItemCreated={() => {
                    reload();
                    onPantryItemCreated?.();
                  }}
                />
                {onReceiptRequested ? <button className="pantry-button-secondary" onClick={onReceiptRequested} type="button">{receiptText.action}</button> : null}
                {onImportRequested && (
                  <button
                    className="pantry-button-secondary"
                    onClick={onImportRequested}
                    type="button"
                  >
                    Import from image
                  </button>
                )}
              </div>
            </EmptyShelf>
          ) : items.length === 0 && !list.isRefreshing ? (
            <EmptyShelf foods={["jar"]} title="Nothing on this shelf">
              <p className="mt-2 text-sm text-[#69766c]">No pantry items match these filters.</p>
              <button className="mt-3 rounded-lg px-3 py-2 text-sm font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" onClick={() => { setSearchQuery(""); setSelectedLocation(""); setSelectedExpiration(null); }} type="button">Clear filters</button>
            </EmptyShelf>
          ) : (
            <div aria-busy={list.isRefreshing} className="space-y-7">
              {groupedItems.map(([location, groupItems]) => <section className="overflow-hidden rounded-[1.75rem] border border-[#e5e1d8] bg-white" key={location}>
                {/* What stands on each shelf is what is really there. */}
                <div className="flex items-end justify-between gap-4 bg-[#f4ead0] pl-5 pr-4 pt-4 sm:pl-6 sm:pr-6">
                  <div className="shrink-0 pb-4">
                    <h2 className="[font-family:Georgia,serif] text-2xl font-bold tracking-[-0.02em] text-[#1c2c24]">{location || "No location"}</h2>
                    <p className="mt-0.5 text-sm font-semibold text-[#5b5338]">{latest.matchesByLocation[location] ?? groupItems.length} {(latest.matchesByLocation[location] ?? groupItems.length) === 1 ? "item" : "items"}</p>
                  </div>
                  <ScaledFoodRow className="h-16 min-w-0 justify-end gap-2 sm:h-20 sm:gap-3" foods={shelfArt(groupItems.map((item) => item.name), 6)} settle />
                </div>
                <Plank slim />
                <ul className="divide-y divide-[#ebe7dd]">
              {groupItems.map((item) => {
                const isExpired = item.expiresOn !== null && item.expiresOn < todayKey;
                const isExpiringSoon = item.expiresOn !== null &&
                  item.expiresOn >= todayKey &&
                  item.expiresOn <= expiringSoonEndKey;

                return (
                  <li className="min-w-0 transition-colors hover:bg-[#fbfaf6]" key={item.id}>
                    <div className="flex items-center justify-between gap-2 py-2 pl-4 pr-2 sm:gap-3 sm:py-1.5 sm:pl-6 sm:pr-4">
                      <ScaledFoodRow className="h-8 w-9 shrink-0 justify-center" foods={shelfArt([item.name], 1)} />
                      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                      <h3 className="w-full min-w-0 flex-1 text-base font-semibold leading-tight text-[#1c2c24]">
                        <button
                          className="block max-w-full rounded-md text-left max-sm:-my-2 max-sm:py-2 [overflow-wrap:anywhere] transition-colors hover:text-[#35644f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35644f]"
                          onClick={() => setEditingItem(item)}
                          type="button"
                        >
                          {formatPantryItemDescription(item)}
                        </button>
                      </h3>
                      {item.expiresOn ? <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${isExpired ? "bg-[#a04d38] text-white" : isExpiringSoon ? "bg-[#ecc068] text-[#1c2c24]" : "bg-[#f1f3ed] text-[#69766c]"}`}>
                        {isExpired ? "Expired" : "Expires"} {expirationLabel(item.expiresOn)}
                      </span> : null}
                      </div>
                      <div className="flex shrink-0 sm:gap-1" role="group" aria-label={`Actions for ${item.name}`}>
                        <button
                          aria-label={`Edit ${item.name}`}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#35644f] transition-colors hover:bg-[#e8f1e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
                          onClick={() => setEditingItem(item)}
                          title="Edit"
                          type="button"
                        >
                          <ActionIcon action="edit" className="h-5 w-5" />
                        </button>
                        <button
                          aria-label={deletingId === item.id ? `Deleting ${item.name}` : `Delete ${item.name}`}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#9b4f40] transition-colors hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDeletePantryItem(item)}
                          title="Delete"
                          type="button"
                        >
                          {deletingId === item.id ? (
                            <span aria-hidden="true" className="text-lg leading-none">…</span>
                          ) : (
                            <ActionIcon action="delete" className="h-5 w-5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
                </ul>
              </section>)}
              {list.hasMore ? <LoadMore onLoadMore={list.loadMore} state={list.moreState} /> : null}
            </div>
          )}
        </div>
      </div>
      {editingItem ? (
        <EditPantryItemDialog
          itemId={editingItem.id}
          itemName={editingItem.name}
          onClose={() => setEditingItem(null)}
          onPantryItemUpdated={() => {
            reload();
            onPantryItemCreated?.();
          }}
        />
      ) : null}
    </>
  );
}
