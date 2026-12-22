import { isManualGroceryItem, shownGroceryQuantity, shownGroceryUnit, type GroceryItem } from "@pantry/shared/grocery";
import { useState } from "react";

import GroceryTransferDialog from "@/components/GroceryTransferDialog";
import GroceryLineRow from "@/components/grocery/GroceryLineRow";
import RemovedGroceryItems from "@/components/grocery/RemovedGroceryItems";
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

function focusItemsHeading() {
  document.querySelector<HTMLElement>("[data-grocery-items-heading]")?.focus();
}

/** Progress, actions, and every item on the open list. */
export default function GroceryItems({ editor, trip, disabled, onAddItem, onReload }: GroceryItemsProps) {
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const { draft, preview, list, isDirty } = editor;
  if (!draft || !preview || !list) {
    return null;
  }

  const lines = new Map(preview.lines.map((line) => [line.id, line]));
  const recipeNames = new Map(preview.recipes.map((recipe) => [recipe.id, recipe.name]));
  const recipeCounts = countRecipes(draft.recipes);
  const savedItems = new Map(list.items.map((item) => [item.lineKey, item]));
  const removedItems = draft.items.filter((item) => item.dismissed);
  // Purchased items go last, and items that need a pantry check go first.
  const items = draft.items.filter((item) => !item.dismissed).sort((left, right) =>
    Number(left.checked) - Number(right.checked) ||
    Number(Boolean(lines.get(right.lineKey)?.pantryCheck)) - Number(Boolean(lines.get(left.lineKey)?.pantryCheck)));
  const purchasedCount = items.filter((item) => item.checked).length;
  const isComplete = items.length > 0 && purchasedCount === items.length;

  const transferItems = items.flatMap((item) => {
    const saved = savedItems.get(item.lineKey);
    return item.checked && saved?.purchaseInstanceId && saved.checked && !saved.dismissed && !saved.transferred
      ? [{
          lineKey: item.lineKey, purchaseInstanceId: saved.purchaseInstanceId, name: item.name,
          quantity: shownGroceryQuantity(item), unit: shownGroceryUnit(item),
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
    return [
      recipes.length ? `Recipes: ${recipes.join(", ")}` : null,
      line?.pantryItemName ? `Pantry: ${line.pantryItemName}` : null,
    ].filter(Boolean).join(" · ");
  }

  function removeItem(item: GroceryItem) {
    const index = items.findIndex(({ lineKey }) => lineKey === item.lineKey);
    if (isManualGroceryItem(item)) {
      editor.removeItem(item.lineKey);
    } else {
      editor.updateItem(item.lineKey, { dismissed: true });
    }
    // Keep keyboard users in the list, next to the item they removed.
    requestAnimationFrame(() => {
      const buttons = document.querySelectorAll<HTMLButtonElement>("[data-grocery-line-remove]");
      const target = buttons[index] ?? buttons[index - 1];
      if (target) {
        target.focus();
      } else {
        focusItemsHeading();
      }
    });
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

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <h2
          className="[font-family:Georgia,serif] text-xl font-bold leading-tight text-[#24342b]"
          data-grocery-items-heading
          id="grocery-items-title"
          tabIndex={-1}
        >
          Items to buy
        </h2>
        {items.length ? (
          <div className="w-full rounded-xl bg-[#edf3ed] px-4 py-3 sm:w-52" role="status">
            <p className="text-sm font-bold text-[#35644f]">{purchasedCount} of {items.length} purchased</p>
            <progress aria-label="Shopping progress" className="pantry-progress mt-2" max={items.length} value={purchasedCount} />
          </div>
        ) : null}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        {isComplete && transferItems.length > 0 ? <button className="pantry-button-secondary" disabled={isDirty || disabled} onClick={trip.openTransfer} type="button">Add to pantry</button> : null}
        {isComplete ? <button className="pantry-button-secondary" disabled={isDirty || disabled} onClick={() => void trip.resetTrip()} type="button">Reset</button> : null}
        <button className="pantry-button-secondary" disabled={disabled || purchasedCount === items.length} onClick={() => void shareList(list.name)} type="button">Share list</button>
        <button aria-haspopup="dialog" className="pantry-button-primary max-sm:order-first" data-grocery-add-item disabled={disabled} onClick={onAddItem} type="button">+ Add item</button>
        <button className="pantry-button-primary max-sm:order-first" disabled={!isDirty || disabled} onClick={() => void editor.save()} type="button">
          {editor.busy === "saving" ? "Saving..." : "Save list"}
        </button>
        {isDirty ? <span className="col-span-2 text-sm font-semibold text-[#9b5f34]">Unsaved changes</span> : null}
      </div>
      {shareMessage ? <p className="mb-4 text-sm text-[#526354]" role="status">{shareMessage}</p> : null}
      {items.length ? (
        <p className="mb-4 text-sm text-[#6f7a71]">
          Use the pencil to change an amount, then Save list. Purchased items save automatically; checking a new item saves the list first.
        </p>
      ) : null}
      {trip.isChecking ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">Saving purchase…</p> : null}
      {editor.busy === "calculating" ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">Updating your list…</p> : null}
      {trip.message ? <p className="mb-3 text-sm font-semibold text-[#35644f]" role="status">{trip.message}</p> : null}
      {trip.tripError && !trip.isTransferOpen ? <p className="mb-3 text-sm font-semibold text-red-800" role="alert">{trip.tripError} <button className="underline" onClick={onReload} type="button">Reload list</button></p> : null}
      {trip.isTransferOpen ? <GroceryTransferDialog busy={trip.isTripBusy} error={trip.tripError} items={transferItems} onClose={trip.closeTransfer} onSubmit={trip.transfer} /> : null}
      {items.length ? (
        <ul className="divide-y divide-[#ebe7dd] border-y border-[#e5e1d8]">
          {items.map((item) => (
            <GroceryLineRow
              disabled={disabled}
              isTransferred={savedItems.get(item.lineKey)?.transferred ?? false}
              item={item}
              key={item.lineKey}
              line={lines.get(item.lineKey)}
              onChange={(change) => editor.updateItem(item.lineKey, change)}
              onRemove={() => removeItem(item)}
              onToggle={() => void trip.toggleItem(item, items.every(({ lineKey, checked }) => checked || lineKey === item.lineKey))}
              source={describeSource(item)}
            />
          ))}
        </ul>
      ) : (
        <div className="border-y border-dashed border-[#d8d3c8] py-8 text-center">
          <p className="text-sm font-semibold text-[#6f7a71]">
            {draft.recipes.length === 0 && draft.pantryItemIds.length === 0
              ? "Use Add item above to type an item or choose from your pantry and recipes."
              : "Your pantry covers the selected recipes, or all generated items have been removed."}
          </p>
        </div>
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
