import { MAX_GROCERY_RECIPES, type GroceryItem } from "@pantry/shared/grocery";
import { useImperativeHandle, useRef, useState, type FormEvent, type Ref } from "react";

import PantryPickerDialog from "@/components/PantryPickerDialog";
import RecipePickerDialog from "@/components/RecipePickerDialog";
import RecipeRecommendationsDialog from "@/components/RecipeRecommendationsDialog";
import type { GroceryDraftApi } from "@/hooks/grocery/useGroceryDraft";
import { countRecipes, withManualRecipeCount } from "@/lib/grocery-draft-state";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { titleCaseIngredientName } from "@/lib/ingredient-normalization";

export type AddGroceryItemDialogHandle = { open: () => void };

type AddGroceryItemDialogProps = {
  ref: Ref<AddGroceryItemDialogHandle>;
  editor: GroceryDraftApi;
  disabled: boolean;
  onClosed: () => void;
};

// 16px text on phones, so iOS Safari does not zoom in on focus.
const inputStyle = "h-11 min-w-0 rounded-xl border border-[#d9e1d7] bg-white px-3 text-base outline-none focus:border-[#35644f] sm:text-sm";

/** Add an item by name, or choose recipes and pantry items for the server to calculate from. */
export default function AddGroceryItemDialog({ ref, editor, disabled, onClosed }: AddGroceryItemDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const { draft, preview } = editor;
  const recipes = draft?.recipes ?? [];
  const manualRecipes = recipes.filter(({ source }) => source === "MANUAL");
  const plannedRecipes = recipes.filter(({ source }) => source === "WEEKLY_PLAN");
  const selectedRecipeCount = new Set(recipes.map(({ recipeId }) => recipeId)).size;

  useImperativeHandle(ref, () => ({
    open() {
      dialogRef.current?.showModal();
      requestAnimationFrame(() => nameRef.current?.focus());
    },
  }), []);

  function close() {
    dialogRef.current?.close();
  }

  async function changeAndClose(change: Parameters<GroceryDraftApi["changeSources"]>[0]) {
    if (await editor.changeSources(change)) {
      close();
    }
  }

  async function addManualItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !name.trim()) {
      return;
    }
    const item: GroceryItem = {
      lineKey: `custom:${crypto.randomUUID()}`,
      name: titleCaseIngredientName(name.trim()),
      baseQuantity: formatIngredientQuantity(quantity.trim()) ?? "",
      baseUnit: unit.trim(),
      quantityOverride: null,
      unitOverride: null,
      checked: false,
      dismissed: false,
      pantryItemId: null,
    };
    if (await editor.changeSources({ items: [...draft.items, item] })) {
      setName("");
      setQuantity("");
      setUnit("");
      close();
    }
  }

  function commitRecipes(counts: ReadonlyMap<string, number>) {
    const current = countRecipes(manualRecipes);
    if (current.size === counts.size && [...counts].every(([id, count]) => current.get(id) === count)) {
      close();
      return;
    }
    // Recipes already on the list keep their place; new ones go at the end.
    const ids = new Set([...current.keys(), ...counts.keys()]);
    void changeAndClose({ recipes: [...ids].reduce(
      (next, recipeId) => withManualRecipeCount(next, recipeId, counts.get(recipeId) ?? 0), recipes) });
  }

  function commitPantryItems(pantryItemIds: string[]) {
    const current = new Set(draft?.pantryItemIds);
    if (current.size === pantryItemIds.length && pantryItemIds.every((id) => current.has(id))) {
      close();
      return;
    }
    void changeAndClose({ pantryItemIds });
  }

  return (
    <dialog
      aria-labelledby="grocery-sources-title"
      className="pantry-dialog"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          close();
        }
      }}
      onClose={onClosed}
      ref={dialogRef}
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]" id="grocery-sources-title">Add item</h2>
            <p className="mt-1 text-sm text-[#6f7a71]">Type an item or choose from your pantry and recipes.</p>
          </div>
          <button aria-label="Close add item dialog" className="pantry-dialog-close" onClick={close} type="button">Close</button>
        </div>
        <form className="mt-5 rounded-2xl bg-[#f5f7f1] p-4" onSubmit={(event) => void addManualItem(event)}>
          <label className="text-sm font-bold text-[#344b3a]" htmlFor="manual-grocery-name">Add an item manually</label>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_6rem_auto]">
            <input className={`${inputStyle} col-span-2 sm:col-span-1`} disabled={disabled} id="manual-grocery-name" maxLength={200} onChange={(event) => setName(event.target.value)} placeholder="Item name" ref={nameRef} required value={name} />
            <input aria-label="Quantity" className={inputStyle} disabled={disabled} maxLength={100} onChange={(event) => setQuantity(event.target.value)} placeholder="Qty" value={quantity} />
            <input aria-label="Unit" className={inputStyle} disabled={disabled} maxLength={100} onChange={(event) => setUnit(event.target.value)} placeholder="Unit" value={unit} />
            <button className="pantry-button-primary col-span-2 sm:col-span-1" disabled={disabled} type="submit">Add item</button>
          </div>
        </form>
        <div className="mt-5 border-t border-[#e8e9e1] pt-5">
          <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#7b887e]">Or add from</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <RecipePickerDialog
              disabled={disabled}
              maxSelections={MAX_GROCERY_RECIPES - plannedRecipes.length}
              onCommit={commitRecipes}
              selectedCounts={countRecipes(manualRecipes)}
            />
            <PantryPickerDialog
              disabled={disabled}
              onCommit={commitPantryItems}
              selectedIds={draft?.pantryItemIds ?? []}
            />
            <RecipeRecommendationsDialog
              disabled={disabled || recipes.length >= MAX_GROCERY_RECIPES}
              emptyMessage={preview?.recipeCount === 0
                ? "Create a recipe to receive recommendations."
                : preview && preview.recipeCount === selectedRecipeCount
                  ? "All of your recipes are already on this list."
                  : "No other recipes match your pantry or current grocery list."}
              onAddRecipe={(recipeId) => void editor.changeSources({
                recipes: [...recipes, { recipeId, source: "MANUAL", plannedServings: null }],
              })}
              onOpen={() => void editor.refreshRecommendations()}
              recommendations={preview?.recommendations ?? []}
            />
            {recipes.length >= MAX_GROCERY_RECIPES ? (
              <span className="text-sm font-semibold text-[#6f7a71]" role="status">Maximum of 200 recipe selections reached.</span>
            ) : null}
          </div>
        </div>
        {editor.busy === "calculating" ? <p className="mt-4 text-sm font-semibold text-[#69736b]" role="status">Updating your list...</p> : null}
        {editor.error ? <p className="mt-4 text-sm font-semibold text-red-800" role="alert">{editor.error}</p> : null}
      </div>
    </dialog>
  );
}
