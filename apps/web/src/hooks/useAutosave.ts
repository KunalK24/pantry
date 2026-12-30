"use client";

import { useEffect, useRef, useState } from "react";

import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { createAutosave, type Autosave, type SaveFailure, type SaveState } from "@/lib/autosave";

/** Saves edits by themselves. Leaving only asks first when a save has failed. */
export function useAutosave(save: () => Promise<void>, classifyError: (error: unknown) => SaveFailure): Autosave & { state: SaveState } {
  const [state, setState] = useState<SaveState>("saved");
  const saveRef = useRef(save);
  const classifyRef = useRef(classifyError);
  const autosaveRef = useRef<Autosave | null>(null);

  useEffect(() => {
    saveRef.current = save;
    classifyRef.current = classifyError;
  });

  function get() {
    autosaveRef.current ??= createAutosave({
      save: () => saveRef.current(),
      classifyError: (error) => classifyRef.current(error),
      onStateChange: setState,
    });
    return autosaveRef.current;
  }

  // Moving to another page sends what is still waiting. After a failure, the warning below has already asked.
  const failedRef = useRef(false);
  const hasFailed = state === "offline" || state === "conflict" || state === "rejected";
  useEffect(() => { failedRef.current = hasFailed; }, [hasFailed]);
  useEffect(() => () => {
    if (failedRef.current) {
      autosaveRef.current?.discard();
    } else {
      void autosaveRef.current?.flush();
    }
  }, []);

  useUnsavedChangesWarning(hasFailed, state !== "saved");

  return {
    state,
    markChanged: () => get().markChanged(),
    flush: () => get().flush(),
    discard: () => get().discard(),
    hasUnsaved: () => get().hasUnsaved(),
  };
}
