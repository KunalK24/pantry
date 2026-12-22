import type { GroceryListSummary } from "@pantry/shared/grocery";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

type GrocerySidebarProps = {
  lists: GroceryListSummary[];
  selectedListId: string | null;
  /** Counts unsaved items on the open list. */
  selectedItemCount?: number;
  isCreating: boolean;
  error: string | null;
  disabled: boolean;
  onCreatingChange: (isCreating: boolean) => void;
  onCreate: (name: string) => void;
  onSelect: (id: string) => void;
  children?: ReactNode;
};

export default function GrocerySidebar({
  lists, selectedListId, selectedItemCount, isCreating, error, disabled, onCreatingChange, onCreate, onSelect, children,
}: GrocerySidebarProps) {
  const [name, setName] = useState("");
  const listRef = useRef<HTMLUListElement>(null);

  // On smaller screens the lists scroll sideways, so bring the open one into view. The row is
  // hidden while a list loads, so this waits until it has a size.
  useEffect(() => {
    const row = listRef.current;
    if (!row || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      const current = row.querySelector<HTMLElement>('[aria-current="page"]');
      if (!current || row.scrollWidth <= row.clientWidth) {
        return;
      }
      const rowBox = row.getBoundingClientRect();
      const currentBox = current.getBoundingClientRect();
      if (currentBox.left < rowBox.left || currentBox.right > rowBox.right) {
        row.scrollLeft += currentBox.left - rowBox.left - 16;
      }
    });
    observer.observe(row);
    return () => observer.disconnect();
  }, [selectedListId, lists.length]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() && !disabled) {
      onCreate(name.trim());
    }
  }

  return (
    <aside aria-label="Your grocery lists" className="min-w-0 rounded-[1.5rem] border border-[#e2e4da] bg-white p-4 shadow-[0_12px_32px_rgba(36,52,43,0.04)] lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]">Your lists</h2>
        <button className="min-h-9 rounded-lg bg-[#e9f1e9] px-2.5 py-1.5 text-xs font-bold text-[#35644f] hover:bg-[#dbe9dc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50" data-first-use-target="grocery-list" disabled={disabled} onClick={() => { setName(""); onCreatingChange(true); }} type="button">+ New list</button>
      </div>
      {isCreating ? (
        <form className="mt-4 space-y-2" onSubmit={submit}>
          <label className="block text-xs font-bold text-[#4d5b50]" htmlFor="new-grocery-list-name">List name</label>
          <input autoFocus className="h-11 w-full rounded-lg border border-[#cbd5cb] px-3 text-base outline-none sm:text-sm focus:border-[#35644f]" id="new-grocery-list-name" maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="e.g. Weekend shop" required value={name} />
          <div className="flex gap-2"><button className="pantry-button-primary" disabled={disabled} type="submit">Create</button><button className="min-h-11 rounded-lg px-2 py-2 text-xs font-bold text-[#69766c]" onClick={() => onCreatingChange(false)} type="button">Cancel</button></div>
        </form>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-800" role="alert">{error}</p> : null}
      {lists.length ? <ul ref={listRef} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:mt-4 lg:block lg:space-y-1.5 lg:overflow-visible lg:px-0 lg:pb-0">{lists.map((list) => (
        <li className="shrink-0 lg:shrink" key={list.id}>
          <button aria-current={list.id === selectedListId ? "page" : undefined} className={`flex max-w-[14rem] items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors lg:w-full lg:max-w-none lg:py-3 ${list.id === selectedListId ? "bg-[#e8f0e8] font-bold text-[#294e3e]" : "bg-[#f5f6f1] text-[#526258] hover:bg-[#eef0e9] lg:bg-transparent lg:hover:bg-[#f5f6f1]"}`} disabled={disabled} onClick={() => onSelect(list.id)} type="button"><span className="min-w-0 truncate">{list.name}</span><span className="shrink-0 text-xs text-[#7f8d81]">{list.id === selectedListId ? selectedItemCount ?? list.itemCount : list.itemCount}</span></button>
        </li>
      ))}</ul> : <p className="mt-5 text-sm leading-6 text-[#69766c]">Create a list for your next shop.</p>}
      {children}
    </aside>
  );
}
