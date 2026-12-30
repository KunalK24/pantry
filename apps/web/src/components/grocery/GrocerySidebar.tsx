import type { GroceryListSummary } from "@pantry/shared/grocery";
import { useEffect, useRef } from "react";

import NewGroceryListForm from "@/components/grocery/NewGroceryListForm";

type GrocerySidebarProps = {
  lists: GroceryListSummary[];
  selectedListId: string | null;
  /** Counts what is on the open list now, which can be ahead of its last save. */
  selectedItemCount?: number;
  isCreating: boolean;
  error: string | null;
  disabled: boolean;
  onCreatingChange: (isCreating: boolean) => void;
  onCreate: (name: string) => void;
  onSelect: (id: string) => void;
};

export default function GrocerySidebar({
  lists, selectedListId, selectedItemCount, isCreating, error, disabled, onCreatingChange, onCreate, onSelect,
}: GrocerySidebarProps) {
  const listRef = useRef<HTMLUListElement>(null);
  // A new list starts last and moves to the top once the lists reload, so its place counts as a change too.
  const selectedIndex = lists.findIndex((list) => list.id === selectedListId);

  // The lists scroll sideways on smaller screens and down on larger ones, so bring the open one into view. The row is
  // hidden while a list loads and shrinks when recipes appear below it, so this follows its size.
  useEffect(() => {
    const row = listRef.current;
    if (!row || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      const current = row.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current) {
        return;
      }
      const rowBox = row.getBoundingClientRect();
      const currentBox = current.getBoundingClientRect();
      if (row.scrollWidth > row.clientWidth && (currentBox.left < rowBox.left || currentBox.right > rowBox.right)) {
        row.scrollLeft += currentBox.left - rowBox.left - 16;
      }
      if (row.scrollHeight > row.clientHeight && (currentBox.top < rowBox.top || currentBox.bottom > rowBox.bottom)) {
        row.scrollTop += currentBox.bottom - rowBox.bottom + 16;
      }
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [selectedListId, selectedIndex, lists.length]);

  // Many lists scroll within half of the column GroceryListEditor puts them in, or all of it with no recipes below. The
  // column only has a maximum height, which a percentage cannot measure, so these repeat that height.
  return (
    <aside aria-label="Your grocery lists" className={`min-w-0 rounded-[1.75rem] border border-[#e5e1d8] bg-white p-4 ${lists.length ? "lg:flex lg:max-h-[max(16.5rem,calc((100dvh-7rem)/2))] lg:shrink-0 lg:flex-col lg:overflow-hidden lg:only:max-h-[max(16.5rem,calc(100dvh-7rem))]" : ""}`}>
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]">Your lists</h2>
        <button className="min-h-9 rounded-full bg-[#e4ede5] px-3 py-1.5 text-xs font-bold text-[#35644f] hover:bg-[#dbe9dc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50" data-first-use-target="grocery-list" disabled={disabled} onClick={() => onCreatingChange(true)} type="button">+ New list</button>
      </div>
      {isCreating ? (
        <NewGroceryListForm className="mt-4 shrink-0" disabled={disabled} onCancel={() => onCreatingChange(false)} onCreate={onCreate} />
      ) : null}
      {error ? <p className="mt-3 shrink-0 text-sm text-red-800" role="alert">{error}</p> : null}
      {lists.length ? <ul ref={listRef} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:-mb-4 lg:block lg:min-h-0 lg:space-y-1.5 lg:overflow-x-hidden lg:overflow-y-auto lg:pt-1 lg:pb-4">{lists.map((list) => (
        <li className="shrink-0 lg:shrink" key={list.id}>
          <button aria-current={list.id === selectedListId ? "page" : undefined} className={`flex max-w-[14rem] items-center justify-between gap-2 rounded-full px-4 py-2.5 text-left text-sm transition-colors lg:w-full lg:max-w-none lg:py-3 ${list.id === selectedListId ? "bg-[#1d4435] font-bold text-[#fff4df]" : "bg-[#f5f6f1] text-[#526258] hover:bg-[#eef0e9] lg:bg-transparent lg:hover:bg-[#f5f6f1]"}`} disabled={disabled} onClick={() => onSelect(list.id)} type="button"><span className="min-w-0 truncate">{list.name}</span><span className={`shrink-0 text-xs ${list.id === selectedListId ? "" : "text-[#69766c]"}`}>{list.id === selectedListId ? selectedItemCount ?? list.itemCount : list.itemCount}</span></button>
        </li>
      ))}</ul> : <p className="mt-5 text-sm leading-6 text-[#69766c]">Create a list for your next shop.</p>}
    </aside>
  );
}
