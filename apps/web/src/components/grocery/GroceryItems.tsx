import { groupByAisle } from "@pantry/shared/aisle";
import { shelfArt } from "@pantry/shared/food-art";
import { isManualGroceryItem, purchasedGroceryAmount, shouldCheckAtHome, type GroceryItem } from "@pantry/shared/grocery";
import { receiptText } from "@pantry/shared/receipt";
import { useState } from "react";

import GroceryTransferDialog from "@/components/GroceryTransferDialog";
import ReceiptScanDialog from "@/components/ReceiptScanDialog";
import GroceryLineRow from "@/components/grocery/GroceryLineRow";
import RemovedGroceryItems from "@/components/grocery/RemovedGroceryItems";
import { EmptyShelf, Plank, ScaledFoodRow } from "@/components/Shelf";
import type { GroceryDraftApi } from "@/hooks/grocery/useGroceryDraft";
import type { ShoppingTrip } from "@/hooks/grocery/useShoppingTrip";
import { isAbortError } from "@/lib/grocery-api";
import { countRecipes } from "@/lib/grocery-draft-state";
import { shareGroceryList } from "@/lib/grocery-export";

type GroceryItemsProps = {
  editor: GroceryDraftApi;
  trip: ShoppingTrip;
  disabled: boolean;
  onAddItem: () => void;
  onReload: () => void;
};

const HOME_CHECK = "Check at home first";

function focusItemsHeading() {
  document.querySelector<HTMLElement>("[data-grocery-items-heading]")?.focus();
}

/** Progress, actions, and every item on the open list. */
export default function GroceryItems({ editor, trip, disabled, onAddItem, onReload }: GroceryItemsProps) {
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  // Changing an amount can move a staple to another section, so an open item stays where it was opened.
  const [openStaples, setOpenStaples] = useState<ReadonlyMap<string, boolean>>(new Map());
  const { draft, preview, list } = editor;
  if (!draft || !preview || !list) {
    return null;
  }

  const lines = new Map(preview.lines.map((line) => [line.id, line]));
  const recipeNames = new Map(preview.recipes.map((recipe) => [recipe.id, recipe.name]));
  const simpleMealNames = new Map(preview.simpleMeals?.map((meal) => [meal.id, meal.name]));
  const recipeCounts = countRecipes(draft.recipes);
  const savedItems = new Map(list.items.map((item) => [item.lineKey, item]));
  const removedItems = draft.items.filter((item) => item.dismissed);
  const shown = draft.items.filter((item) => !item.dismissed);
  const remaining = shown.filter((item) => !item.checked);
  const mayBeAtHome = (item: GroceryItem) => openStaples.get(item.lineKey) ?? shouldCheckAtHome(item, lines.get(item.lineKey));
  function holdPlace(item: GroceryItem, isOpen: boolean) {
    const isStaple = mayBeAtHome(item);
    setOpenStaples((current) => {
      const next = new Map(current);
      if (isOpen) {
        next.set(item.lineKey, isStaple);
      } else {
        next.delete(item.lineKey);
      }
      return next;
    });
  }
  // Items to buy by store section, then ones that may be at home already, then purchased items.
  const sections: { title: string; items: GroceryItem[] }[] = [
    ...groupByAisle(remaining.filter((item) => !mayBeAtHome(item))),
    { title: HOME_CHECK, items: remaining.filter(mayBeAtHome).sort((left, right) => left.name.localeCompare(right.name)) },
    { title: "Purchased", items: shown.filter((item) => item.checked) },
  ].filter((section) => section.items.length > 0);
  const items = sections.flatMap((section) => section.items);
  const purchasedCount = items.filter((item) => item.checked).length;
  const isComplete = items.length > 0 && purchasedCount === items.length;

  const transferItems = items.flatMap((item) => {
    const line = lines.get(item.lineKey);
    const saved = savedItems.get(item.lineKey);
    return item.checked && saved?.purchaseInstanceId && saved.checked && !saved.dismissed && !saved.transferred
      ? [{
          lineKey: item.lineKey, purchaseInstanceId: saved.purchaseInstanceId, name: item.name,
          ...purchasedGroceryAmount(item), isCheck: shouldCheckAtHome(item, line) && Boolean(item.store?.isCheck || line?.isStaple),
        }]
      : [];
  });

  function describeSource(item: GroceryItem) {
    if (isManualGroceryItem(item)) {
      return "Added manually";
    }
    const line = lines.get(item.lineKey);
    const recipes = (line?.recipeIds ?? []).flatMap((id) => {
      const name = recipeNames.get(id);
      const count = recipeCounts.get(id) ?? 0;
      return name ? [`${name}${count > 1 ? ` ×${count}` : ""}`] : [];
    });
    const meals = (line?.recipeIds ?? []).flatMap((id) => simpleMealNames.get(id) ?? []);
    return [
      meals.length ? `Meal plan: ${meals.join(", ")}` : null,
      recipes.length ? `Recipes: ${recipes.join(", ")}` : null,
      line?.pantryItemName ? `Pantry: ${line.pantryItemName}` : null,
    ].filter(Boolean).join(" · ");
  }

  function removeItem(item: GroceryItem) {
    const index = items.findIndex(({ lineKey }) => lineKey === item.lineKey);
    holdPlace(item, false);
    if (isManualGroceryItem(item)) {
      editor.removeItem(item.lineKey);
    } else {
      editor.updateItem(item.lineKey, { dismissed: true });
    }
    // Keep keyboard users in the list, next to the item they removed.
    requestAnimationFrame(() => {
      const buttons = document.querySelectorAll<HTMLButtonElement>("[data-grocery-line-details]");
      const target = buttons[index] ?? buttons[index - 1];
      if (target) {
        target.focus();
      } else {
        focusItemsHeading();
      }
    });
  }

  async function clearList() {
    setShareMessage(null);
    if (await editor.clearList()) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-grocery-undo-clear]")?.focus());
    }
  }

  async function shareList(name: string) {
    setShareMessage(null);
    try {
      setShareMessage(await shareGroceryList(name, items));
    } catch (error) {
      if (!isAbortError(error)) {
        setShareMessage("Could not share this list. Please try again.");
      }
    }
  }

  // Goes by the ticks on screen, so the button does not wait for them to save. Opening the review does.
  const canTransfer = items.some((item) => item.checked && !savedItems.get(item.lineKey)?.transferred);
  // Items already in the pantry stay locked until the trip is reset, even if the list is never finished.
  const canReset = isComplete || items.some((item) => savedItems.get(item.lineKey)?.transferred);
  // Phones show the actions two to a row, so an odd one out widens Add item.
  const canClear = draft.items.length > 0 || draft.recipes.length > 0;
  const hasOddActions = [canTransfer, canReset, canClear].filter(Boolean).length % 2 === 0;

  return (
    <>
      <h2 className="sr-only" data-grocery-items-heading id="grocery-items-title" tabIndex={-1}>Items to buy</h2>
      {items.length ? (
        // The shelf fills with what has been bought.
        <div className="mb-5 overflow-hidden rounded-[1.5rem] bg-[#cfdccb]">
          <div className="flex items-end justify-between gap-4 px-5 pt-4">
            <div className="shrink-0 pb-4" role="status">
              <p className="[font-family:Georgia,serif] text-2xl font-bold leading-tight tracking-[-0.02em] text-[#1c2c24]">{isComplete ? "All done" : `${items.length - purchasedCount} to buy`}</p>
              <p className="text-sm font-semibold text-[#34463a]">{purchasedCount} of {items.length} purchased</p>
            </div>
            <ScaledFoodRow className="h-16 min-w-0 justify-end gap-2 sm:h-20 sm:gap-3" foods={shelfArt(items.filter((item) => item.checked).map((item) => item.name), 7)} settle />
          </div>
          <Plank slim />
          <progress aria-label="Shopping progress" className="pantry-progress rounded-none!" max={items.length} value={purchasedCount} />
        </div>
      ) : null}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        {canTransfer ? <button className="pantry-button-secondary" disabled={disabled} onClick={() => void trip.reviewTransfer()} type="button">Add to pantry</button> : null}
        <button aria-haspopup="dialog" className="pantry-button-secondary" disabled={disabled} onClick={() => void trip.scanReceipt()} type="button">{receiptText.action}</button>
        {canReset ? <button className="pantry-button-secondary" disabled={disabled} onClick={() => void trip.resetTrip()} type="button">Reset</button> : null}
        <button className="pantry-button-secondary" disabled={disabled || purchasedCount === items.length} onClick={() => void shareList(list.name)} type="button">Share list</button>
        {canClear ? <button className="pantry-button-secondary" disabled={disabled} onClick={() => void clearList()} type="button">Clear list</button> : null}
        <button aria-haspopup="dialog" className={`pantry-button-primary max-sm:order-first ${hasOddActions ? "max-sm:col-span-2" : ""}`} data-grocery-add-item disabled={disabled} onClick={onAddItem} type="button">+ Add item</button>
      </div>
      {editor.canUndoClear ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#e2e4da] bg-white px-4 py-2" role="status">
          <p className="text-sm font-semibold text-[#344b3a]">List cleared.</p>
          <button className="min-h-11 px-2 text-sm font-bold text-[#35644f] underline" data-grocery-undo-clear disabled={disabled} onClick={() => void editor.undoClear().then(() => requestAnimationFrame(focusItemsHeading))} type="button">Undo</button>
        </div>
      ) : null}
      {shareMessage ? <p className="mb-4 text-sm text-[#526354]" role="status">{shareMessage}</p> : null}
      {items.length ? (
        <p className="mb-4 text-sm text-[#6f7a71]">
          Select an item to see details or change its amount. Changes save automatically.
        </p>
      ) : null}
      {editor.ticksOffline || editor.saveState === "offline" ? <p className="mb-3 text-sm font-semibold text-[#9b5f34]" role="status">Can’t reach Pantry right now. Your changes are kept here and will save automatically.</p> : null}
      {editor.busy === "calculating" ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">Updating your list…</p> : null}
      {trip.message ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">{trip.message}</p> : null}
      {trip.tripError && !trip.isTransferOpen ? <p className="mb-3 text-sm font-semibold text-red-800" role="alert">{trip.tripError} <button className="underline" onClick={onReload} type="button">Reload list</button></p> : null}
      {trip.isTransferOpen ? <GroceryTransferDialog busy={trip.isTripBusy} error={trip.tripError} items={transferItems} onClose={trip.closeTransfer} onSubmit={trip.transfer} /> : null}
      {trip.isScanOpen ? <ReceiptScanDialog groceryListId={list.id} onClose={trip.closeScan} onSaved={() => void trip.adoptReceipt()} /> : null}
      {items.length ? (
        // One flat list, so a row is not recreated when it moves to another section.
        <ul>
          {sections.flatMap((section) => [
            <li className="border-b border-[#e5e1d8] pb-2 pt-7" key={section.title}>
              <h3 className="[font-family:Georgia,serif] text-xl font-bold tracking-[-0.02em] text-[#1c2c24]">{section.title}</h3>
              {section.title === HOME_CHECK ? <p className="mt-1 text-sm text-[#69766c] sm:text-base">You may already have enough of these. Select one to take it off the list.</p> : null}
            </li>,
            ...section.items.map((item) => <GroceryLineRow
              disabled={disabled}
              isTransferred={savedItems.get(item.lineKey)?.transferred ?? false}
              item={item}
              key={item.lineKey}
              line={lines.get(item.lineKey)}
              onChange={(change) => editor.updateItem(item.lineKey, change)}
              onOpenChange={(isOpen) => holdPlace(item, isOpen)}
              onRemove={() => removeItem(item)}
              onToggle={() => void trip.toggleItem(item, items.every(({ lineKey, checked }) => checked || lineKey === item.lineKey))}
              source={describeSource(item)}
              toggleDisabled={editor.busy === "updating"}
            />),
          ])}
        </ul>
      ) : (
        <EmptyShelf foods={["greens", "milk", "bread"]} headingLevel="h3" title="Nothing to buy yet">
          <p className="mt-2 text-sm text-[#69766c]">
            {draft.recipes.length === 0 && !preview.simpleMeals && draft.pantryItemIds.length === 0
              ? "Use Add item above to type an item or choose from your pantry and recipes."
              : "Your pantry covers your meals, or all generated items have been removed."}
          </p>
        </EmptyShelf>
      )}
      {removedItems.length ? (
        <RemovedGroceryItems
          disabled={disabled}
          items={removedItems}
          onRestore={(item) => {
            editor.updateItem(item.lineKey, { dismissed: false });
            requestAnimationFrame(focusItemsHeading);
          }}
        />
      ) : null}
    </>
  );
}
