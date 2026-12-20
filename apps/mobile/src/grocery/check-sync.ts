const MAX_CONFLICT_RETRIES = 5;

export type CheckFailure = "conflict" | "missing" | "offline" | "rejected";
export type CheckSyncResult = { status: "saved" | "offline" | "rejected"; hasReloaded: boolean; error?: unknown };

type CheckSyncOptions = {
  /** Saves one tick against the current list revision. */
  saveCheck: (lineKey: string, checked: boolean) => Promise<void>;
  /** Loads the latest list after another device changed it. */
  reloadList: () => Promise<void>;
  classifyError: (error: unknown) => CheckFailure;
  /** Receives ticks that the server has not confirmed yet. */
  onPendingChange: (pending: ReadonlyMap<string, boolean>) => void;
};

/**
 * Saves ticks one at a time so shoppers can keep tapping. Each save needs the revision
 * returned by the previous one, and a tick is safe to repeat on a newer list.
 */
export function createCheckSync({ saveCheck, reloadList, classifyError, onPendingChange }: CheckSyncOptions) {
  const pending = new Map<string, boolean>();
  let running: Promise<CheckSyncResult> | null = null;

  const publish = () => onPendingChange(new Map(pending));

  async function saveAll(): Promise<CheckSyncResult> {
    let hasReloaded = false;
    let conflicts = 0;

    while (pending.size > 0) {
      const [lineKey, checked] = pending.entries().next().value!;
      try {
        await saveCheck(lineKey, checked);
        conflicts = 0;
        // A newer tap on the same item stays queued.
        if (pending.get(lineKey) === checked) pending.delete(lineKey);
        publish();
      } catch (error) {
        let failure = classifyError(error);
        let cause = error;
        if (failure === "missing") pending.delete(lineKey);
        if (failure === "missing" || (failure === "conflict" && conflicts < MAX_CONFLICT_RETRIES)) {
          conflicts += 1;
          try {
            await reloadList();
            hasReloaded = true;
            publish();
            continue;
          } catch (reloadError) {
            cause = reloadError;
            failure = classifyError(reloadError);
          }
        }
        if (failure === "offline") {
          publish();
          return { status: "offline", hasReloaded, error: cause };
        }
        pending.clear();
        publish();
        return { status: "rejected", hasReloaded, error: cause };
      }
    }

    return { status: "saved", hasReloaded };
  }

  /** Saves queued ticks, joining a save that is already running. */
  function flush(): Promise<CheckSyncResult> {
    running ??= saveAll().finally(() => { running = null; });
    return running;
  }

  return {
    set(lineKey: string, checked: boolean) {
      pending.set(lineKey, checked);
      publish();
    },
    flush,
    isSaving: () => running !== null,
  };
}
