import { shownGroceryQuantity, shownGroceryUnit, type GroceryItem, type GroceryPreviewLine } from "@pantry/shared/grocery";
import { useId } from "react";

import RemoveIcon from "@/components/RemoveIcon";
import { formatIngredientQuantity } from "@/lib/grocery-list";

type GroceryLineRowProps = {
  item: GroceryItem;
  /** How the server calculated this item. */
  line?: GroceryPreviewLine;
  source: string;
  disabled: boolean;
  isTransferred: boolean;
  onToggle: () => void;
  onChange: (change: Partial<GroceryItem>) => void;
  onRemove: () => void;
};

export default function GroceryLineRow({
  item, line, source, disabled, isTransferred, onToggle, onChange, onRemove,
}: GroceryLineRowProps) {
  const inputId = useId();
  const hasOverride = item.quantityOverride !== null || item.unitOverride !== null;
  const pantryAmounts = line?.pantryAmounts ?? [];

  function changeQuantity(quantity: string) {
    onChange({ quantityOverride: quantity === item.baseQuantity ? null : quantity });
  }

  return (
    <li
      className="grid gap-4 py-5 sm:grid-cols-[auto_minmax(0,1fr)_minmax(7rem,0.42fr)_minmax(7rem,0.42fr)_auto] sm:items-center"
    >
      <button
        aria-label={`Mark ${item.name} as purchased`}
        aria-pressed={item.checked}
        className={`flex size-7 items-center justify-center rounded-full border text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50 ${
          item.checked
            ? "border-[#35644f] bg-[#35644f] text-white"
            : "border-[#c9cfc7] bg-[#fbfaf6] text-transparent hover:border-[#35644f]"
        }`}
        disabled={disabled || isTransferred}
        onClick={onToggle}
        type="button"
      >
        <span
          aria-hidden="true"
          className={`block h-3 w-1.5 rotate-45 border-b-2 border-r-2 ${
            item.checked ? "border-white" : "border-transparent"
          }`}
        />
      </button>
      <div className="min-w-0 self-center">
        <p
          className={`text-base font-bold ${
            item.checked
              ? "text-[#9aa49c] line-through"
              : "text-[#24342b]"
          }`}
        >
          {item.name}
        </p>
        {line?.pantryCheck && !item.checked ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-[#9b5f34]">
            You have {line.pantryCheck}. Is that enough?
            <button
              aria-label={`I have enough ${item.name}`}
              className="rounded-md font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
              disabled={disabled}
              onClick={onRemove}
              type="button"
            >
              I have enough
            </button>
          </p>
        ) : pantryAmounts.length > 0 ? <p className="mt-1 truncate text-xs font-semibold text-[#35644f]" title={`In pantry: ${pantryAmounts.join(" · ")}`}>In pantry: {pantryAmounts.join(" · ")}</p> : null}
        {line?.coverage === "tentative" ? (
          <p className="mt-1 text-xs font-bold text-[#9b5f34]">Package size needs confirmation</p>
        ) : null}
        {isTransferred ? <p className="mt-1 text-xs font-bold text-[#35644f]">Added to pantry this trip</p> : null}
        {source ? (
          <p className="mt-1 text-xs font-medium text-[#8b958c]">
            {source}
          </p>
        ) : null}
        {line?.warning && !line.pantryCheck ? (
          <p className="mt-1 text-xs font-semibold text-[#9b5f34]">
            {line.warning}
          </p>
        ) : null}
        {hasOverride ? (
          <button
            className="mt-2 rounded-md text-xs font-bold text-[#35644f] underline decoration-[#b9c7b8] underline-offset-4 transition-colors hover:text-[#2d5644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
            disabled={disabled}
            onClick={() => onChange({ quantityOverride: null, unitOverride: null })}
            type="button"
          >
            Use calculated amount
          </button>
        ) : null}
      </div>
      <div>
        <label
          className="text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]"
          htmlFor={`${inputId}-quantity`}
        >
          Quantity
        </label>
        <input
          className="mt-1 h-10 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-sm font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
          id={`${inputId}-quantity`}
          maxLength={100}
          onChange={(event) => changeQuantity(event.target.value)}
          onBlur={(event) => changeQuantity(formatIngredientQuantity(event.target.value) ?? "")}
          type="text"
          value={shownGroceryQuantity(item)}
        />
      </div>
      <div>
        <label
          className="text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]"
          htmlFor={`${inputId}-unit`}
        >
          Unit
        </label>
        <input
          className="mt-1 h-10 w-full rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-sm font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
          id={`${inputId}-unit`}
          maxLength={100}
          onChange={(event) => onChange({ unitOverride: event.target.value === item.baseUnit ? null : event.target.value })}
          type="text"
          value={shownGroceryUnit(item)}
        />
      </div>
      <button
        aria-label={`Remove ${item.name} from grocery list`}
        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#9b4f40] transition-colors hover:bg-[#f6e8e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:cursor-not-allowed disabled:opacity-50"
        data-grocery-line-remove
        disabled={disabled}
        onClick={onRemove}
        title="Remove item"
        type="button"
      >
        <RemoveIcon className="h-5 w-5" />
      </button>
    </li>
  );
}
