export type SaveFailure = "offline" | "conflict" | "rejected";
export type SaveState = "saved" | "unsaved" | "saving" | SaveFailure;

const SAVE_DELAY_MS = 500;
const OFFLINE_RETRY_MS = 5000;

type AutosaveOptions = {
  /** Sends the latest version of what is being edited. */
  save: () => Promise<void>;
  classifyError: (error: unknown) => SaveFailure;
  onStateChange: (state: SaveState) => void;
};

/**
 * Saves shortly after each change, one save at a time. A change made during a save is sent next.
 * An offline save is tried again on its own. A conflict stops saving until the edits are discarded.
 */
export function createAutosave({ save, classifyError, onStateChange }: AutosaveOptions) {
  let hasChanges = false;
  let running: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let state: SaveState = "saved";
  // Discarding moves this on, so a save that was already running cannot bring its edits back.
  let generation = 0;

  function setState(next: SaveState) {
    state = next;
    onStateChange(next);
  }

  function stopTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function schedule(delay: number) {
    stopTimer();
    timer = setTimeout(() => void flush(), delay);
  }

  async function saveAll(): Promise<boolean> {
    const startedAt = generation;
    setState("saving");
    try {
      while (hasChanges) {
        hasChanges = false;
        await save();
      }
      setState("saved");
      return true;
    } catch (error) {
      if (generation !== startedAt) {
        return false;
      }
      hasChanges = true;
      const failure = classifyError(error);
      setState(failure);
      if (failure === "offline") {
        schedule(OFFLINE_RETRY_MS);
      } else {
        stopTimer();
      }
      return false;
    }
  }

  /** Saves now instead of after the delay. Resolves to whether everything is saved. */
  function flush(): Promise<boolean> {
    stopTimer();
    if (running) {
      return running;
    }
    if (!hasChanges) {
      return Promise.resolve(true);
    }
    if (state === "conflict") {
      return Promise.resolve(false);
    }
    running = saveAll().finally(() => { running = null; });
    return running;
  }

  return {
    markChanged() {
      hasChanges = true;
      if (state === "conflict") {
        return;
      }
      if (!running) {
        setState("unsaved");
      }
      schedule(SAVE_DELAY_MS);
    },
    flush,
    /** Forgets edits that were not saved. */
    discard() {
      generation += 1;
      stopTimer();
      hasChanges = false;
      setState("saved");
    },
    hasUnsaved: () => hasChanges || running !== null,
  };
}

export type Autosave = ReturnType<typeof createAutosave>;
