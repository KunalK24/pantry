import { useState, type FormEvent } from "react";

import ActionIcon from "@/components/ActionIcon";

type GroceryListHeaderProps = {
  name: string;
  disabled: boolean;
  /** Resolves to whether the new name was saved. */
  onRename: (name: string) => Promise<boolean>;
  onDelete: () => void;
};

export default function GroceryListHeader({ name, disabled, onRename, onDelete }: GroceryListHeaderProps) {
  const [draftName, setDraftName] = useState<string | null>(null);

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = draftName?.trim();
    if (nextName && !disabled && await onRename(nextName)) {
      setDraftName(null);
    }
  }

  return (
    <div className="mb-4 flex items-center justify-between gap-2 sm:mb-5 sm:gap-4">
      <div className="min-w-0 flex-1">
        {draftName !== null ? (
          <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => void rename(event)}>
            <input autoFocus aria-label="List name" className="h-11 min-w-0 flex-1 basis-48 rounded-lg border border-[#cbd5cb] px-3 text-base" maxLength={100} onChange={(event) => setDraftName(event.target.value)} required value={draftName} />
            <button className="pantry-button-primary" disabled={disabled} type="submit">Save name</button>
            <button className="min-h-11 rounded-lg px-2 text-sm text-[#69766c]" onClick={() => setDraftName(null)} type="button">Cancel</button>
          </form>
        ) : (
          <p className="truncate [font-family:Georgia,serif] text-2xl font-bold sm:text-[2rem] leading-tight text-[#24342b]">{name}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {draftName === null ? <button aria-label="Rename list" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#35644f] hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-50" disabled={disabled} onClick={() => setDraftName(name)} title="Rename list" type="button"><ActionIcon action="edit" className="h-5 w-5" /></button> : null}
        <button aria-label="Delete list" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#9b4f40] hover:bg-[#f8ebe5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40] disabled:opacity-50" disabled={disabled} onClick={onDelete} title="Delete list" type="button"><ActionIcon action="delete" className="h-5 w-5" /></button>
      </div>
    </div>
  );
}
