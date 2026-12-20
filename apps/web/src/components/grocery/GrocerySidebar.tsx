import type { GroceryListSummary } from "@pantry/shared/grocery";
import { useState, type FormEvent, type ReactNode } from "react";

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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() && !disabled) {
      onCreate(name.trim());
    }
  }

  return (
    <aside aria-label="Your grocery lists" className="rounded-[1.5rem] border border-[#e2e4da] bg-white p-4 shadow-[0_12px_32px_rgba(36,52,43,0.04)] lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-[#69766c]">Your lists</h2>
        <button className="rounded-lg bg-[#e9f1e9] px-2.5 py-1.5 text-xs font-bold text-[#35644f] hover:bg-[#dbe9dc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50" data-first-use-target="grocery-list" disabled={disabled} onClick={() => { setName(""); onCreatingChange(true); }} type="button">+ New list</button>
      </div>
      {isCreating ? (
        <form className="mt-4 space-y-2" onSubmit={submit}>
          <label className="block text-xs font-bold text-[#4d5b50]" htmlFor="new-grocery-list-name">List name</label>
          <input autoFocus className="h-10 w-full rounded-lg border border-[#cbd5cb] px-3 text-sm outline-none focus:border-[#35644f]" id="new-grocery-list-name" maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="e.g. Weekend shop" required value={name} />
          <div className="flex gap-2"><button className="pantry-button-primary" disabled={disabled} type="submit">Create</button><button className="rounded-lg px-2 py-2 text-xs font-bold text-[#69766c]" onClick={() => onCreatingChange(false)} type="button">Cancel</button></div>
        </form>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-800" role="alert">{error}</p> : null}
      {lists.length ? <ul className="mt-4 space-y-1.5">{lists.map((list) => (
        <li key={list.id}>
          <button aria-current={list.id === selectedListId ? "page" : undefined} className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-3 text-left text-sm transition-colors ${list.id === selectedListId ? "bg-[#e8f0e8] font-bold text-[#294e3e]" : "text-[#526258] hover:bg-[#f5f6f1]"}`} disabled={disabled} onClick={() => onSelect(list.id)} type="button"><span className="min-w-0 truncate">{list.name}</span><span className="shrink-0 text-xs text-[#7f8d81]">{list.id === selectedListId ? selectedItemCount ?? list.itemCount : list.itemCount}</span></button>
        </li>
      ))}</ul> : <p className="mt-5 text-sm leading-6 text-[#69766c]">Create a list for your next shop.</p>}
      {children}
    </aside>
  );
}
