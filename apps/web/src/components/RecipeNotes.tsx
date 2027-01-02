"use client";

import { isRecipeDetail, maxRecipeNoteLength, notePapers, type NotePaper, type RecipeNoteChange } from "@pantry/shared/recipe";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";

import ActionIcon from "@/components/ActionIcon";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { clientFetch } from "@/lib/client-cache";

const FAILED = "Unable to save your note. Please try again.";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";
/** Soft pencil. Bradley Hand comes with iPhones and Macs. */
const pencil = "[font-family:'Bradley_Hand',var(--font-handwriting),cursive] text-[#45443f]";
/** Written lines sit on the ruled ones, which scroll with the text. */
const ruledPaper = "bg-[repeating-linear-gradient(transparent_0_calc(2rem-1px),#dfbd68_calc(2rem-1px)_2rem)] bg-local leading-8";
/** Each paper lies a little differently, as if put down by hand. */
const paperAngles = ["-rotate-1", "rotate-1", "-rotate-[0.5deg]"];
const sheetAngles = ["-rotate-3 -translate-x-1.5", "rotate-5 translate-x-1"];
const smallButton = `min-h-11 rounded-lg text-sm font-semibold hover:underline disabled:opacity-60 ${focusRing}`;

async function saveNote(recipeId: string, note: RecipeNoteChange): Promise<string[]> {
  const response = await clientFetch(`/api/recipes/${recipeId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !isRecipeDetail(payload)) {
    // A word that is not allowed, or a note changed on another device.
    const isExplained = (response.status === 422 || response.status === 409) && typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string";
    throw new Error(isExplained ? String(payload.error) : FAILED);
  }
  return payload.notes ?? [];
}

/** Starts a note. Sits in the row of recipe actions while there is room for one more. */
export function AddNoteButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button className={`flex min-h-11 items-center gap-2 rounded-lg text-sm font-bold text-[#344b3a] hover:text-[#1d4435] ${focusRing}`} data-recipe-note="add" onClick={onOpen} type="button">
      <ActionIcon action="note" className="size-5 shrink-0 text-[#35644f]" />
      Add a note
    </button>
  );
}

/** The notes as a small stack of paper tucked behind a card, newest on top. Its parent must be `relative` and the card after it too. */
export function NoteStack({ notes, onOpen }: { notes: string[]; onOpen: () => void }) {
  return (
    <button aria-label={notes.length > 1 ? `Open my ${notes.length} notes` : "Open my note"} className={`group absolute bottom-full right-6 h-[4.75rem] w-[min(15rem,75%)] translate-y-4 rounded-[3px] text-left ${focusRing}`} data-recipe-note="stack" onClick={onOpen} type="button">
      {notes.slice(1).map((_, index) => <span className={`absolute inset-0 rounded-[3px] bg-[#f0cf7c] shadow-[0_1px_4px_rgba(70,50,20,0.25)] ${sheetAngles[index % sheetAngles.length]}`} key={index} />)}
      <span className="absolute inset-0 rotate-1 rounded-[3px] bg-[#f7dc94] px-4 pt-2 shadow-[0_2px_8px_rgba(70,50,20,0.22)] group-hover:-translate-y-1 motion-safe:transition-transform">
        <span className={`line-clamp-2 break-words text-[1.05rem] leading-[1.35rem] ${pencil}`}>{notes.at(-1)}</span>
      </span>
    </button>
  );
}

function findOnPage(part: "stack" | "add") {
  return document.querySelector<HTMLElement>(`[data-recipe-note="${part}"]`);
}

/** Moves the papers between a place on the page and where they lie when open. Null when there is nothing to animate. */
function flyPapers(dialog: HTMLElement | null, place: HTMLElement | null, direction: "out" | "back") {
  if (!dialog || !place || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return null;
  }
  const from = place.getBoundingClientRect();
  return [...dialog.querySelectorAll("form")].map((paper, index) => {
    const to = paper.getBoundingClientRect();
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    const onPage = `translate(${x}px, ${y}px) scale(${Math.min(from.width / to.width, 1)})`;
    return direction === "out"
      ? paper.animate([{ transform: onPage }, { transform: "none" }], { duration: 480, delay: index * 60, easing: "cubic-bezier(0.2, 1.1, 0.35, 1)", fill: "backwards" })
      : paper.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: onPage, opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" });
  });
}

/** Every note out of its stack and over the page, to read and write on, or one blank paper when `isNew`. Mount it to open it. */
export function NotesDialog({ recipeId, notes, isNew, onChange, onClose }: { recipeId: string; notes: string[]; isNew: boolean; onChange: (notes: string[]) => void; onClose: () => void }) {
  /** What has been typed on each paper, by its key. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const papers = isNew ? [{ key: "new", note: null }] : notePapers(notes);
  const isPaperChanged = ({ key, note }: NotePaper) => (drafts[key] ?? note ?? "").trim() !== (note ?? "");
  const isChanged = papers.some(isPaperChanged);
  useUnsavedChangesWarning(isChanged);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    // Opening notes to read them should not bring up a phone's keyboard.
    (dialog?.querySelector<HTMLElement>("[data-new-note]") ?? closeRef.current)?.focus();
    const flights = flyPapers(dialog, findOnPage(isNew ? "add" : "stack"), "out");
    const stack = isNew ? null : findOnPage("stack");
    if (stack) {
      stack.style.opacity = "0";
    }
    return () => {
      flights?.forEach((flight) => flight.cancel());
      if (stack) {
        stack.style.opacity = "";
      }
      // What opened this may be gone by now.
      requestAnimationFrame(() => (findOnPage(isNew ? "add" : "stack") ?? findOnPage("stack") ?? findOnPage("add"))?.focus());
    };
  }, [isNew]);

  /** Puts the papers back on the page, then closes. */
  async function leave(place: HTMLElement | null) {
    setIsLeaving(true);
    const stack = findOnPage("stack");
    if (stack) {
      stack.style.opacity = "";
    }
    await Promise.allSettled((flyPapers(dialogRef.current, place, "back") ?? []).map(({ finished }) => finished));
    onClose();
  }

  function close() {
    if (savingKey === null && !isLeaving && (!isChanged || window.confirm("Discard your changes?"))) {
      void leave(findOnPage(isNew ? "add" : "stack"));
    }
  }

  function closeFromBackground(event: MouseEvent) {
    if (event.target === event.currentTarget) {
      close();
    }
  }

  async function save({ key, note }: NotePaper, after: string | null) {
    if (savingKey !== null) {
      return;
    }
    setSavingKey(key);
    setFailure(null);
    try {
      const saved = await saveNote(recipeId, { before: note, after });
      // The stack has to be on the page before a new note can land on it.
      flushSync(() => onChange(saved));
      if (isNew) {
        await leave(findOnPage("stack"));
        return;
      }
      if (saved.length === 0) {
        onClose();
        return;
      }
      setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([other]) => other !== key)));
      closeRef.current?.focus();
    } catch (caught) {
      // A lost connection is a TypeError with a message people can't use.
      setFailure({ key, message: caught instanceof Error && !(caught instanceof TypeError) ? caught.message : FAILED });
    }
    setSavingKey(null);
  }

  return (
    <dialog
      aria-label={papers.length > 1 ? "My notes" : "My note"}
      className="m-0 h-dvh max-h-none w-dvw max-w-none overflow-y-auto overflow-x-hidden bg-transparent backdrop:bg-black/15 backdrop:transition-colors backdrop:duration-300 backdrop:starting:bg-black/0 data-leaving:backdrop:bg-black/0"
      data-leaving={isLeaving || undefined}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClose={onClose}
      ref={dialogRef}
    >
      <button aria-label="Close notes" className="fixed right-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white text-[#1c2c24] shadow-[0_2px_10px_rgba(40,32,16,0.3)] hover:bg-[#f0ede3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" disabled={savingKey !== null} onClick={close} ref={closeRef} type="button">
        <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 16 16"><path d="m3 3 10 10M13 3 3 13" /></svg>
      </button>
      <div className="flex min-h-full flex-col px-5 pb-10 pt-20 sm:px-8" onClick={closeFromBackground}>
        <div className="my-auto flex flex-wrap items-start justify-center gap-x-8 gap-y-9" onClick={closeFromBackground}>
          {papers.map((paper, index) => (
            <form className={`relative w-[min(22rem,100%)] rounded-[4px] rounded-br-[2rem] bg-[#f7dc94] px-6 pb-1 pt-6 shadow-[0_2px_5px_rgba(50,40,20,0.2),0_16px_38px_rgba(40,32,16,0.38)] ${paperAngles[index % paperAngles.length]}`} key={paper.key} style={{ zIndex: papers.length - index }} onSubmit={(event) => { event.preventDefault(); if (isPaperChanged(paper)) { void save(paper, drafts[paper.key]); } }}>
              <span aria-hidden="true" className="absolute -top-3 left-1/2 h-7 w-28 -translate-x-1/2 rotate-2 bg-[#fffaf0]/80 shadow-[0_1px_2px_rgba(70,50,20,0.18)]" />
              <textarea aria-label={papers.length > 1 ? `Note ${index + 1}` : "Note"} className={`field-sizing-content block ${papers.length > 1 ? "min-h-24" : "min-h-40"} w-full resize-none border-0 text-[1.2rem] outline-none ${pencil} ${ruledPaper}`} data-new-note={isNew || undefined} disabled={savingKey !== null} maxLength={maxRecipeNoteLength} onChange={(event) => { const { value } = event.target; setDrafts((current) => ({ ...current, [paper.key]: value })); }} value={drafts[paper.key] ?? paper.note ?? ""} />
              {failure?.key === paper.key ? <p className="mt-3 text-sm font-semibold text-red-900" role="alert">{failure.message}</p> : null}
              <div className="flex min-h-11 items-center justify-end gap-5">
                {index === 0 ? <p className="mr-auto text-xs text-[#5b4a20]">Only you can see {papers.length > 1 ? "these" : "this"}.</p> : null}
                {paper.note === null ? null : <button className={`${smallButton} text-[#8a3a26]`} disabled={savingKey !== null} onClick={() => { if (window.confirm("Delete this note?")) { void save(paper, null); } }} type="button">Delete</button>}
                {isPaperChanged(paper) ? <button className={`${smallButton} text-[#1d4435]`} disabled={savingKey !== null} type="submit">{savingKey === paper.key ? "Saving..." : "Save"}</button> : null}
              </div>
            </form>
          ))}
        </div>
      </div>
    </dialog>
  );
}
