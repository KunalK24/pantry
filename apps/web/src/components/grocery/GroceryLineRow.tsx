import {
  groceryAmountOverride, groceryAmountText, groceryNeedText, groceryRecipeAmount, groceryStoreAmount, purchasedGroceryAmount, shouldCheckAtHome, type GroceryItem, type GroceryPreviewLine,
} from "@pantry/shared/grocery";
import { useId, useRef, useState, type KeyboardEvent } from "react";

import { formatIngredientQuantity } from "@/lib/grocery-list";

type GroceryLineRowProps = {
  item: GroceryItem;
  /** How the server calculated this item. */
  line?: GroceryPreviewLine;
  source: string;
  disabled: boolean;
  /** Ticks stay available while other changes are being saved. */
  toggleDisabled: boolean;
  isTransferred: boolean;
  onToggle: () => void;
  onChange: (change: Partial<GroceryItem>) => void;
  onOpenChange: (isOpen: boolean) => void;
  onRemove: () => void;
};

const amountInput = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#ded9cf] bg-white px-3 text-base font-semibold text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:opacity-50";
const amountLabel = "text-sm font-semibold text-[#526354]";
const textButton = "min-h-11 rounded-md px-1 text-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
const focusGreen = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";

/** One item to buy: its name, then its amount. Selecting it shows where it came from, and changes or removes it. */
export default function GroceryLineRow({
  item, line, source, disabled, toggleDisabled, isTransferred, onToggle, onChange, onOpenChange, onRemove,
}: GroceryLineRowProps) {
  const id = useId();
  const detailsButtonRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const hasOverride = item.quantityOverride !== null || item.unitOverride !== null;
  const pantryAmounts = line?.pantryAmounts ?? [];
  const isToggleDisabled = toggleDisabled || isTransferred;

  const amount = purchasedGroceryAmount(item);
  const store = groceryStoreAmount(item);
  const need = groceryRecipeAmount(item);
  // Something to check at home shows what recipes use, not what to buy.
  const mayBeAtHome = shouldCheckAtHome(item, line);
  const shownAmount = mayBeAtHome ? need : groceryAmountText(item);

  function changeAmount(change: Partial<typeof amount>) {
    const next = { ...amount, ...change };
    onChange(groceryAmountOverride(item, next.quantity, next.unit));
  }

  function show(nextOpen: boolean) {
    setIsOpen(nextOpen);
    onOpenChange(nextOpen);
  }

  function close() {
    show(false);
    requestAnimationFrame(() => detailsButtonRef.current?.focus());
  }

  function closeOnEnter(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      close();
    }
  }

  return (
    <li className="border-b border-[#ebe7dd] transition-colors hover:bg-[#fbfaf6]">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 py-1.5 sm:gap-x-3 sm:py-2.5">
        {/* A full-size tap target around a smaller drawn circle. It stays focusable while a tick saves, so keyboard users keep their place. */}
        <button
          aria-disabled={isToggleDisabled}
          aria-label={`Mark ${item.name} as purchased`}
          aria-pressed={item.checked}
          className="group -ml-2 flex size-11 items-center justify-center rounded-full focus-visible:outline-none aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:ml-0"
          onClick={() => {
            if (!isToggleDisabled) {
              onToggle();
            }
          }}
          type="button"
        >
          <span
            aria-hidden="true"
            className={`flex size-7 items-center justify-center rounded-full border transition-colors group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[#35644f] ${
              item.checked ? "border-[#35644f] bg-[#35644f]" : "border-[#aebaaf] bg-[#fbfaf6] group-hover:border-[#35644f]"
            }`}
          >
            <span className={`block h-3 w-1.5 rotate-45 border-b-2 border-r-2 ${item.checked ? "border-white" : "border-transparent"}`} />
          </span>
        </button>
        <div className="min-w-0">
          <button
            aria-controls={`${id}-details`}
            aria-expanded={isOpen}
            className={`flex min-h-11 w-full items-center justify-between gap-4 rounded-lg text-left text-base sm:pr-3 sm:text-lg ${focusGreen}`}
            data-grocery-line-details
            onClick={() => show(!isOpen)}
            ref={detailsButtonRef}
            title="Details and changes"
            type="button"
          >
            <span className="min-w-0">
              <span className={`font-semibold ${item.checked ? "text-[#69766c] line-through" : "text-[#24342b]"}`}>{item.name}</span>
              {line?.pantryCheck && !item.checked ? <span className="block text-sm text-[#69766c] sm:text-base">You have {line.pantryCheck}</span>
                : line?.isStaple && mayBeAtHome && !item.checked ? <span className="block text-sm text-[#69766c] sm:text-base">One of your staples</span> : null}
            </span>
            <span className={`max-w-[55%] shrink-0 text-right sm:max-w-[65%] ${item.checked || mayBeAtHome ? "text-[#69766c]" : "font-semibold text-[#35644f]"}`}>
              {shownAmount}
              {!mayBeAtHome && !item.checked && groceryNeedText(item) ? <span className="hidden text-base font-normal text-[#69766c] sm:inline"> for {need}</span> : null}
            </span>
          </button>
          {line?.coverage === "tentative" ? <p className="mt-1 text-sm font-semibold text-[#9b5f34]">Package size needs confirmation</p> : null}
          {line?.warning && !line.pantryCheck && !line.isStaple ? <p className="mt-1 text-sm font-semibold text-[#9b5f34]">{line.warning}</p> : null}
          {isTransferred ? <p className="mt-1 text-sm font-semibold text-[#35644f]">Added to pantry this trip</p> : null}
        </div>
      </div>
      {isOpen ? (
        <div
          className="mb-3 rounded-xl bg-[#f4f6f1] p-4 sm:ml-14 sm:mr-3"
          id={`${id}-details`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              close();
            }
          }}
        >
          <div className="space-y-1 text-sm text-[#526354] sm:text-base">
            {source ? <p>{source}</p> : null}
            {mayBeAtHome && store ? <p>If you’re out, buy {store.text}.</p> : null}
            {(hasOverride || (store && !mayBeAtHome)) && need ? <p>Recipes need {need}</p> : null}
            {pantryAmounts.length && !line?.pantryCheck ? <p>In pantry: {pantryAmounts.join(" · ")}</p> : null}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-sm">
            <div>
              <label className={amountLabel} htmlFor={`${id}-quantity`}>Quantity</label>
              <input
                className={amountInput}
                disabled={disabled}
                id={`${id}-quantity`}
                maxLength={100}
                onBlur={(event) => changeAmount({ quantity: formatIngredientQuantity(event.target.value) ?? "" })}
                onChange={(event) => changeAmount({ quantity: event.target.value })}
                onKeyDown={closeOnEnter}
                type="text"
                value={amount.quantity}
              />
            </div>
            <div>
              <label className={amountLabel} htmlFor={`${id}-unit`}>Unit</label>
              <input
                className={amountInput}
                disabled={disabled}
                id={`${id}-unit`}
                maxLength={100}
                onChange={(event) => changeAmount({ unit: event.target.value })}
                onKeyDown={closeOnEnter}
                type="text"
                value={amount.unit}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            <button className="pantry-button-secondary" onClick={close} type="button">Done</button>
            {hasOverride ? (
              <button
                aria-label={`Use the calculated amount for ${item.name}`}
                className={`${textButton} text-[#35644f] focus-visible:outline-[#35644f]`}
                disabled={disabled}
                onClick={() => onChange({ quantityOverride: null, unitOverride: null })}
                type="button"
              >
                Reset amount
              </button>
            ) : null}
            <button
              aria-label={mayBeAtHome ? `I have enough ${item.name}` : `Remove ${item.name} from grocery list`}
              className={`${textButton} ${mayBeAtHome ? "text-[#35644f] focus-visible:outline-[#35644f]" : "text-[#9b4f40] focus-visible:outline-[#9b4f40]"}`}
              disabled={disabled}
              onClick={onRemove}
              type="button"
            >
              {mayBeAtHome ? "I have enough" : "Remove item"}
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
