"use client";

import { isGroceryListsResponse, type GroceryList as SavedGroceryList, type GroceryListSummary } from "@pantry/shared/grocery";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import GroceryListEditor from "@/components/grocery/GroceryListEditor";
import GrocerySidebar from "@/components/grocery/GrocerySidebar";
import NewGroceryListForm from "@/components/grocery/NewGroceryListForm";
import { EmptyShelf } from "@/components/Shelf";
import { isWeekStart } from "@/hooks/grocery/useWeeklyPlanImport";
import { invalidateClientCache, peekClientCache } from "@/lib/client-cache";
import { blockedMessage, createGroceryList, fetchGroceryLists, isAbortError } from "@/lib/grocery-api";

const listAddress = (id: string, importWeek?: string | null) =>
  `/grocery-list?listId=${encodeURIComponent(id)}${importWeek ? `&importWeek=${encodeURIComponent(importWeek)}` : ""}`;

/** Chooses which list is open. Editing it happens in GroceryListEditor. */
export default function GroceryList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const importWeek = searchParams.get("importWeek");
  const requestedListId = searchParams.get("listId");
  const [lists, setLists] = useState<GroceryListSummary[] | null>(
    () => peekClientCache("/api/grocery-lists", isGroceryListsResponse)?.lists ?? null,
  );
  const [chosenListId, setChosenListId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadNumber, setReloadNumber] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const createdForWeekRef = useRef<string | null>(null);

  const isOnList = (id: string | null) => lists?.some((list) => list.id === id) ?? false;
  const selectedListId = isOnList(requestedListId) ? requestedListId
    : isOnList(chosenListId) ? chosenListId : lists?.[0]?.id ?? null;

  useEffect(() => {
    const controller = new AbortController();
    fetchGroceryLists(controller.signal).then((loaded) => {
      if (!controller.signal.aborted) {
        setLists(loaded);
        setLoadFailed(false);
      }
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted && !isAbortError(cause)) {
        setLoadFailed(true);
      }
    });
    return () => controller.abort();
  }, [reloadNumber, requestedListId]);

  function openList(id: string, week?: string | null) {
    setChosenListId(id);
    router.replace(listAddress(id, week));
  }

  async function create(name: string) {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    setError(null);
    try {
      const list = await createGroceryList(name);
      setLists((current) => [...(current ?? []), { id: list.id, name: list.name, updatedAt: list.updatedAt, itemCount: 0 }]);
      setIsCreating(false);
      openList(list.id, importWeek);
    } catch (cause) {
      setError(blockedMessage(cause) ?? "Could not create the list. Please try again.");
    } finally {
      setIsBusy(false);
    }
  }

  // A planned week needs a list to go on, so the first one is made for it.
  const isCreatingForWeek = importWeek !== null && isWeekStart(importWeek) && lists?.length === 0 && !loadFailed && !error;
  const createForWeek = useEffectEvent((week: string) => void create(`Week of ${week}`));
  useEffect(() => {
    if (isCreatingForWeek && importWeek && createdForWeekRef.current !== importWeek) {
      createdForWeekRef.current = importWeek;
      createForWeek(importWeek);
    }
  }, [importWeek, isCreatingForWeek]);

  function reload() {
    invalidateClientCache(["/api/grocery-lists"]);
    setLoadFailed(false);
    setReloadNumber((current) => current + 1);
  }

  function updateSummary(list: SavedGroceryList) {
    setLists((current) => current?.map((summary) => summary.id === list.id
      ? { ...summary, name: list.name, updatedAt: list.updatedAt, itemCount: list.items.length } : summary) ?? null);
  }

  function handleDeleted() {
    const remaining = lists?.filter((list) => list.id !== selectedListId) ?? [];
    setLists(remaining);
    setChosenListId(remaining[0]?.id ?? null);
    router.replace(remaining[0] ? listAddress(remaining[0].id) : "/grocery-list");
  }

  if ((!lists && !loadFailed) || isCreatingForWeek) {
    return <p className="pantry-loading" role="status">Loading grocery list...</p>;
  }

  if (selectedListId && lists) {
    return (
      <GroceryListEditor
        importWeek={importWeek}
        isCreating={isCreating}
        isListBusy={isBusy}
        key={`${selectedListId}:${reloadNumber}`}
        listError={error}
        listId={selectedListId}
        lists={lists}
        onCreate={(name) => void create(name)}
        onCreatingChange={setIsCreating}
        onDeleted={handleDeleted}
        onImported={() => openList(selectedListId)}
        onListSaved={updateSummary}
        onReload={reload}
        onSelect={openList}
      />
    );
  }

  return (
    <div className="grid gap-5 sm:gap-7 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
      <GrocerySidebar
        disabled={isBusy || loadFailed}
        error={isCreating ? null : error}
        isCreating={false}
        lists={[]}
        onCreate={(name) => void create(name)}
        onCreatingChange={setIsCreating}
        onSelect={openList}
        selectedListId={null}
      />
      {loadFailed ? (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm font-semibold text-red-800">Unable to load your grocery lists. Nothing has been changed.</p>
          <button className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 hover:bg-red-50" onClick={reload} type="button">Try again</button>
        </div>
      ) : (
        <EmptyShelf foods={["greens", "bread", "eggs"]} title="Your shopping starts with a list">
          <p className="mt-2 text-sm text-[#69766c]">Name a list for a trip, a meal plan, or the week ahead.</p>
          {isCreating ? (
            <>
              <NewGroceryListForm className="mx-auto mt-5 max-w-sm" disabled={isBusy} onCancel={() => setIsCreating(false)} onCreate={(name) => void create(name)} />
              {error ? <p className="mt-3 text-sm font-semibold text-red-800" role="alert">{error}</p> : null}
            </>
          ) : (
            <button className="pantry-button-primary mt-5" onClick={() => setIsCreating(true)} type="button">Create your first list</button>
          )}
        </EmptyShelf>
      )}
    </div>
  );
}
