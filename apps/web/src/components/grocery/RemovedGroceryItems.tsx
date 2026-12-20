import type { GroceryItem } from "@pantry/shared/grocery";

type RemovedGroceryItemsProps = { items: GroceryItem[]; disabled: boolean; onRestore: (item: GroceryItem) => void };

export default function RemovedGroceryItems({ items, disabled, onRestore }: RemovedGroceryItemsProps) {
  return (
    <div className="mt-5 rounded-xl border border-[#e5e1d8] bg-white px-4 py-3">
      <h3 className="text-sm font-bold text-[#24342b]">Removed items</h3>
      <p className="mt-1 text-xs text-[#6f7a71]">
        Restore an item if you still need to buy it.
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((item) => (
          <li className="flex items-center gap-2 rounded-lg bg-[#f5f3ed] px-3 py-2 text-sm" key={item.lineKey}>
            <span>{item.name}</span>
            <button
              aria-label={`Restore ${item.name} to grocery list`}
              className="font-bold text-[#35644f] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50"
              disabled={disabled}
              onClick={() => onRestore(item)}
              type="button"
            >
              Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
