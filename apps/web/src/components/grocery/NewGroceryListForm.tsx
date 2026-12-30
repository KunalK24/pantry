import { useState, type FormEvent } from "react";

/** Names a new list. It starts empty each time it is shown. */
export default function NewGroceryListForm({ className = "", disabled, onCancel, onCreate }: {
  className?: string;
  disabled: boolean;
  onCancel: () => void;
  onCreate: (name: string) => void;
}) {
  const [name, setName] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() && !disabled) {
      onCreate(name.trim());
    }
  }

  return (
    <form className={`text-left ${className}`} onSubmit={submit}>
      <label className="pantry-label" htmlFor="new-grocery-list-name">List name</label>
      <input autoFocus className="pantry-input" id="new-grocery-list-name" maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="e.g. Weekend shop" required value={name} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="pantry-button-primary" disabled={disabled} type="submit">Create</button>
        <button className="pantry-button-secondary" onClick={onCancel} type="button">Cancel</button>
      </div>
    </form>
  );
}
