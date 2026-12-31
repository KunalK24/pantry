"use client";

import { isStaplesResponse, MAX_STAPLE_NAME, type StaplesResponse } from "@pantry/shared/staples";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import DialogHeader from "@/components/DialogHeader";
import RemoveIcon from "@/components/RemoveIcon";
import { clientFetch } from "@/lib/client-cache";

const focusGreen = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";

async function requestStaples(path: string, init?: RequestInit): Promise<StaplesResponse> {
  const response = await clientFetch(path, init);
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok && isStaplesResponse(payload)) {
    return payload;
  }
  // Only the limit and blocked words have a message written for the person.
  const message = (response.status === 409 || response.status === 422) && typeof payload === "object" && payload !== null && "error" in payload &&
    typeof payload.error === "string" ? payload.error : "Your staples couldn’t be updated. Please try again.";
  throw new Error(message);
}

function StaplesEditor() {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [data, setData] = useState<StaplesResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [requestNumber, setRequestNumber] = useState(0);
  const [name, setName] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let isCurrent = true;
    requestStaples("/api/staples").then((loaded) => {
      if (isCurrent) {
        setData(loaded);
      }
    }, () => {
      if (isCurrent) {
        setLoadFailed(true);
      }
    });
    return () => { isCurrent = false; };
  }, [requestNumber]);

  async function change(path: string, init: RequestInit, done: string): Promise<boolean> {
    if (busyRef.current) {
      return false;
    }
    busyRef.current = true;
    setIsBusy(true);
    setError(null);
    try {
      setData(await requestStaples(path, init));
      setMessage(done);
      // The button that was used is gone, so keyboard users continue from the text box.
      inputRef.current?.focus();
      return true;
    } catch (caught) {
      setMessage("");
      setError(caught instanceof Error ? caught.message : "Your staples couldn’t be updated. Please try again.");
      return false;
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  }

  const add = (staple: string) => change("/api/staples", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: staple }),
  }, `${staple} added.`);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!/\p{L}/u.test(name)) {
      setError("Enter an ingredient, such as sugar.");
    } else if (await add(name.trim())) {
      setName("");
    }
  }

  if (!data) {
    return loadFailed ? (
      <p className="text-sm font-semibold text-red-800" role="alert">Your staples couldn’t be loaded. <button className="underline" onClick={() => { setLoadFailed(false); setRequestNumber((current) => current + 1); }} type="button">Try again</button></p>
    ) : <p className="pantry-loading" role="status">Loading your staples...</p>;
  }

  return <>
    <section aria-labelledby={`${id}-yours`}>
      <h3 className="pantry-card-title" id={`${id}-yours`}>Your staples</h3>
      {data.staples.length ? (
        <ul className="mt-3 divide-y divide-[#ebe7dd] rounded-2xl border border-[#e5e1d8] bg-white">
          {data.staples.map((staple) => (
            <li className="flex min-h-12 items-center justify-between gap-3 pl-4 pr-1" key={staple.id}>
              <span className="min-w-0 font-semibold text-[#24342b] [overflow-wrap:anywhere]">{staple.name}</span>
              <button aria-label={`Remove ${staple.name}`} className="pantry-row-button pantry-row-button-danger shrink-0" disabled={isBusy} onClick={() => void change(`/api/staples/${staple.id}`, { method: "DELETE" }, `${staple.name} removed.`)} type="button">
                <RemoveIcon className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm leading-6 text-[#5d6b61]">None yet. Add what you never run out of.</p>}
    </section>
    {data.suggestions.length ? (
      <section aria-labelledby={`${id}-suggested`}>
        <h3 className="pantry-label" id={`${id}-suggested`}>Common staples</h3>
        <ul className="flex flex-wrap gap-2">
          {data.suggestions.map((suggestion) => (
            <li key={suggestion}>
              <button aria-label={`Add ${suggestion}`} className={`min-h-11 rounded-full border border-[#cfc9ba] bg-white px-4 text-sm font-bold text-[#1d4435] transition-colors hover:bg-[#edf3ed] disabled:opacity-60 ${focusGreen}`} disabled={isBusy} onClick={() => void add(suggestion)} type="button">+ {suggestion}</button>
            </li>
          ))}
        </ul>
      </section>
    ) : null}
    <form noValidate onSubmit={(event) => void submit(event)}>
      <label className="pantry-label" htmlFor={`${id}-name`}>Add something else</label>
      <div className="flex gap-3">
        <input aria-describedby={`${id}-help`} autoComplete="off" className="pantry-input flex-1" id={`${id}-name`} maxLength={MAX_STAPLE_NAME} onChange={(event) => { setName(event.target.value); setError(null); }} placeholder="Such as sugar" ref={inputRef} type="text" value={name} />
        <button className="pantry-button-primary shrink-0" disabled={isBusy} type="submit">Add</button>
      </div>
      <p className="mt-2 text-sm leading-6 text-[#5d6b61]" id={`${id}-help`}>Be specific: Salt doesn’t cover kosher salt. Water always counts.</p>
    </form>
    {error ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
    <p className="sr-only" role="status">{message}</p>
  </>;
}

/** The button that opens a person's staples, which are the same wherever they are opened from. */
export default function StaplesDialog({ label = "Staples", tone }: { label?: string; tone: "account" | "pantry" }) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return <>
    <button aria-haspopup="dialog" aria-label={label === "Staples" ? undefined : `${label} staples`} className="pantry-button-secondary shrink-0" onClick={() => { setIsOpen(true); dialogRef.current?.showModal(); }} ref={triggerRef} type="button">{label}</button>
    <dialog aria-describedby={`${id}-about`} aria-labelledby={`${id}-title`} className="pantry-dialog pantry-dialog-compact text-left" onClose={() => { setIsOpen(false); triggerRef.current?.focus(); }} ref={dialogRef}>
      {isOpen ? <>
        <DialogHeader closeLabel="Close staples" description="Things you always have at home. Recipes count them as on hand, and grocery lists ask you to check before you buy." descriptionId={`${id}-about`} foods={["oil", "jar"]} onClose={() => dialogRef.current?.close()} title="Staples" titleId={`${id}-title`} tone={tone} />
        <div className="space-y-6 p-5 sm:p-7"><StaplesEditor /></div>
      </> : null}
    </dialog>
  </>;
}
