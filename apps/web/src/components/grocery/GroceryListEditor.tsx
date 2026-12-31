"use client";

import type { GroceryList, GroceryListSummary } from "@pantry/shared/grocery";
import { useRef, useState } from "react";

import AddGroceryItemDialog, { type AddGroceryItemDialogHandle } from "@/components/grocery/AddGroceryItemDialog";
import GroceryItems from "@/components/grocery/GroceryItems";
import GroceryListHeader from "@/components/grocery/GroceryListHeader";
import GroceryListRecipes from "@/components/grocery/GroceryListRecipes";
import GrocerySidebar from "@/components/grocery/GrocerySidebar";
import { useGroceryDraft } from "@/hooks/grocery/useGroceryDraft";
import { useShoppingTrip } from "@/hooks/grocery/useShoppingTrip";
import { useWeeklyPlanImport } from "@/hooks/grocery/useWeeklyPlanImport";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { blockedMessage, deleteGroceryList, isConflict, renameGroceryList } from "@/lib/grocery-api";
import { withManualRecipeCount } from "@/lib/grocery-draft-state";

const errorButton = "rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800 disabled:opacity-50";

type GroceryListEditorProps = {
  listId: string;
  lists: GroceryListSummary[];
  importWeek: string | null;
  isCreating: boolean;
  isListBusy: boolean;
  listError: string | null;
  onCreatingChange: (isCreating: boolean) => void;
  onCreate: (name: string) => void;
  onSelect: (id: string) => void;
  onListSaved: (list: GroceryList) => void;
  onDeleted: () => void;
  onImported: () => void;
  onReload: () => void;
};

/** One open list. Mount it with a key for the list, so switching lists starts clean. */
export default function GroceryListEditor({
  listId, lists, importWeek, isCreating, isListBusy, listError,
  onCreatingChange, onCreate, onSelect, onListSaved, onDeleted, onImported, onReload,
}: GroceryListEditorProps) {
  const editor = useGroceryDraft(listId, onListSaved);
  const trip = useShoppingTrip(listId, editor);
  const weekImport = useWeeklyPlanImport(importWeek, editor, onImported);
  const addItemRef = useRef<AddGroceryItemDialogHandle>(null);
  const [isRenamingOrDeleting, setIsRenamingOrDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { draft, list, preview } = editor;
  const hasFailedSave = editor.saveState === "offline" || editor.saveState === "conflict" || editor.saveState === "rejected";
  const isLoading = !editor.loadFailed && !draft;
  const disabled = !draft || editor.busy !== null || trip.isTripBusy || weekImport.isImporting || isListBusy || isRenamingOrDeleting;

  // A failed save already warns, so this only covers check marks.
  useUnsavedChangesWarning(editor.ticksOffline && !hasFailedSave, editor.hasPendingTicks);

  /** Changes save themselves, so this only asks when some could not be saved. */
  function confirmDiscard(action: string) {
    return !(hasFailedSave || editor.ticksOffline) || window.confirm(`Discard unsaved changes and ${action}?`);
  }

  async function rename(name: string) {
    let isRenamed = false;
    setIsRenamingOrDeleting(true);
    setActionError(null);
    try {
      await editor.updateSaved(async (saved) => {
        const renamed = await renameGroceryList(listId, name, saved.revision);
        editor.confirmRename(renamed);
        onListSaved(renamed);
        isRenamed = true;
      });
      return isRenamed;
    } catch (error) {
      setActionError(isConflict(error)
        ? "This grocery list changed elsewhere. Reload it before renaming."
        : blockedMessage(error) ?? "Could not rename the list. Please try again.");
      return false;
    } finally {
      setIsRenamingOrDeleting(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${list?.name ?? "this list"}” and all its items?`)) {
      return;
    }
    setIsRenamingOrDeleting(true);
    setActionError(null);
    try {
      await deleteGroceryList(listId);
      editor.discardChanges();
      onDeleted();
    } catch {
      setActionError("Could not delete the list. Please try again.");
      setIsRenamingOrDeleting(false);
    }
  }

  function changeRecipeCount(recipeId: string, manualCount: number) {
    if (!draft) {
      return;
    }
    void editor.changeSources({ recipes: withManualRecipeCount(draft.recipes, recipeId, manualCount) });
  }

  return (
    <>
      {isLoading ? <p className="pantry-loading" role="status">Loading grocery list...</p> : null}
      <div className={isLoading ? "hidden" : "grid gap-5 sm:gap-7 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start"}>
        {/* A window too short for both cards lets them scroll with the page, so neither is cut off. */}
        <div className="min-w-0 space-y-3 lg:flex lg:flex-col lg:gap-5 lg:space-y-0 lg:[@media(min-height:42rem)]:sticky lg:[@media(min-height:42rem)]:top-24 lg:[@media(min-height:42rem)]:max-h-[calc(100dvh-7rem)]">
          <GrocerySidebar
            disabled={disabled && !editor.loadFailed}
            error={actionError ?? listError}
            isCreating={isCreating}
            lists={lists}
            onCreate={(name) => { if (confirmDiscard("create a new list")) { onCreate(name); } }}
            onCreatingChange={onCreatingChange}
            onSelect={(id) => { if (id !== listId && confirmDiscard("open another list")) { onSelect(id); } }}
            selectedItemCount={draft?.items.length}
            selectedListId={listId}
          />
          {draft && preview ? (
            <GroceryListRecipes
              disabled={disabled}
              listId={listId}
              occurrences={draft.recipes}
              onChangeCount={changeRecipeCount}
              recipes={preview.recipes}
            />
          ) : null}
        </div>
        <div className="min-w-0 space-y-5 sm:space-y-7">
          {editor.loadFailed ? (
            <div className="flex flex-wrap items-center gap-3" role="alert">
              <p className="text-sm font-semibold text-red-800">Unable to load your grocery list. Nothing has been changed.</p>
              <button className={errorButton} onClick={onReload} type="button">Try again</button>
            </div>
          ) : null}
          {editor.error ? (
            <div className="flex flex-wrap items-center gap-3" role="alert">
              <p className="text-sm font-semibold text-red-800">{editor.error}</p>
              {editor.error.includes("Reload") ? <button className={errorButton} onClick={() => { if (confirmDiscard("reload this grocery list")) { onReload(); } }} type="button">Reload list</button> : null}
              {editor.saveState === "rejected" ? <button className={errorButton} onClick={() => void editor.save()} type="button">Try again</button> : null}
            </div>
          ) : null}
          {weekImport.isImporting ? <p className="text-sm font-semibold text-[#69736b]" role="status">Importing weekly plan...</p> : null}
          {weekImport.error ? (
            <div className="flex flex-wrap items-center gap-3" role="alert">
              <p className="text-sm font-semibold text-red-800">{weekImport.error}</p>
              {weekImport.canRetry ? <button className={errorButton} disabled={disabled} onClick={weekImport.retry} type="button">Try import again</button> : null}
            </div>
          ) : null}
          {weekImport.confirmation ? <p className="text-sm font-bold text-[#35644f]" role="status">{weekImport.confirmation}</p> : null}

          <AddGroceryItemDialog
            disabled={disabled}
            editor={editor}
            onClosed={() => document.querySelector<HTMLElement>("[data-grocery-add-item]")?.focus()}
            ref={addItemRef}
          />

          {list ? (
            <section aria-labelledby="grocery-items-title" className="rounded-[1.75rem] border border-[#e5e1d8] bg-white p-4 sm:p-7">
              <GroceryListHeader disabled={disabled} name={list.name} onDelete={() => void remove()} onRename={rename} />
              <GroceryItems
                disabled={disabled}
                editor={editor}
                onAddItem={() => { editor.clearError(); addItemRef.current?.open(); }}
                onReload={onReload}
                trip={trip}
              />
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
