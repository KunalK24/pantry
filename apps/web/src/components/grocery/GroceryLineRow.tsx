import { shownGroceryQuantity, shownGroceryUnit, type GroceryItem, type GroceryPreviewLine } from "@pantry/shared/grocery";
import { useId, useRef, useState } from "react";

import ActionIcon from "@/components/ActionIcon";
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

const amountInput = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-3 text-base font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:text-sm";
const amountLabel = "text-xs font-bold uppercase tracking-[0.12em] text-[#939c92]";

/** One item to buy, read as "amount name". The pencil opens fields to change the amount. */
export default function GroceryLineRow({
  item, line, source, disabled, isTransferred, onToggle, onChange, onRemove,
}: GroceryLineRowProps) {
  const inputId = useId();
  const amountButtonRef = useRef<HTMLButtonElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const hasOverride = item.quantityOverride !== null || item.unitOverride !== null;
  const pantryAmounts = line?.pantryAmounts ?? [];
  const amount = [shownGroceryQuantity(item), shownGroceryUnit(item)].filter(Boolean).join(" ");

  function changeQuantity(quantity: string) {
    onChange({ quantityOverride: quantity === item.baseQuantity ? null : quantity });
  }

  function finishEditing() {
    setIsEditing(false);
    requestAnimationFrame(() => amountButtonRef.current?.focus());
  }

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 py-4 sm:items-center sm:gap-x-4">
      {/* The button is a full-size tap target around a smaller drawn circle. */}
      <button
        aria-label={`Mark ${item.name} as purchased`}
        aria-pressed={item.checked}
        className="group -m-2 flex size-11 sm:self-center items-center justify-center rounded-full focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        disabled={disabled || isTransferred}
        onClick={onToggle}
        type="button"
      >
        <span
          aria-hidden="true"
          className={`flex size-7 items-center justify-center rounded-full border transition-colors group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[#35644f] ${
            item.checked
              ? "border-[#35644f] bg-[#35644f]"
              : "border-[#c9cfc7] bg-[#fbfaf6] group-enabled:group-hover:border-[#35644f]"
          }`}
        >
          <span
            className={`block h-3 w-1.5 rotate-45 border-b-2 border-r-2 ${
              item.checked ? "border-white" : "border-transparent"
            }`}
          />
        </span>
      </button>
      <div className="min-w-0 self-center">
        <p
          className={`text-base font-bold ${
            item.checked
              ? "text-[#9aa49c] line-through"
              : "text-[#24342b]"
          }`}
        >
          {amount ? `${amount} ${item.name}` : item.name}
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
            aria-label={`Use the calculated amount for ${item.name}`}
            onClick={() => onChange({ quantityOverride: null, unitOverride: null })}
            type="button"
          >
            Reset amount
          </button>
        ) : null}
      </div>
      <div className="-mr-2 flex items-center sm:mr-0">
        <button
          aria-expanded={isEditing}
          aria-label={`Change amount for ${item.name}`}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50 aria-expanded:bg-[#edf3ed]"
          disabled={disabled}
          onClick={() => isEditing ? finishEditing() : setIsEditing(true)}
          ref={amountButtonRef}
          title="Change amount"
          type="button"
        >
          <ActionIcon action="edit" className="h-5 w-5" />
        </button>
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
      </div>
      {isEditing ? (
        <div
          className="col-span-2 col-start-2 mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 sm:max-w-md"
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === "Escape") {
              event.preventDefault();
              finishEditing();
            }
          }}
        >
          <div>
            <label className={amountLabel} htmlFor={`${inputId}-quantity`}>Quantity</label>
            <input
              autoFocus
              className={amountInput}
              disabled={disabled}
              id={`${inputId}-quantity`}
              maxLength={100}
              onBlur={(event) => changeQuantity(formatIngredientQuantity(event.target.value) ?? "")}
              onChange={(event) => changeQuantity(event.target.value)}
              type="text"
              value={shownGroceryQuantity(item)}
            />
          </div>
          <div>
            <label className={amountLabel} htmlFor={`${inputId}-unit`}>Unit</label>
            <input
              className={amountInput}
              disabled={disabled}
              id={`${inputId}-unit`}
              maxLength={100}
              onChange={(event) => onChange({ unitOverride: event.target.value === item.baseUnit ? null : event.target.value })}
              type="text"
              value={shownGroceryUnit(item)}
            />
          </div>
          <button className="pantry-button-secondary" onClick={finishEditing} type="button">Done</button>
        </div>
      ) : null}
    </li>
  );
}
