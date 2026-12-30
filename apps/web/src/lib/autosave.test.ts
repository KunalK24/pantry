import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createAutosave, type SaveFailure, type SaveState } from "./autosave";

function setup(save: () => Promise<void>) {
  const states: SaveState[] = [];
  const autosave = createAutosave({
    save,
    classifyError: (error) => error as SaveFailure,
    onStateChange: (state) => states.push(state),
  });
  return { autosave, states };
}

describe("createAutosave", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("saves changes made close together once", async () => {
    const save = vi.fn(async () => {});
    const { autosave, states } = setup(save);
    autosave.markChanged();
    await vi.advanceTimersByTimeAsync(300);
    autosave.markChanged();
    await vi.advanceTimersByTimeAsync(300);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toBe("saved");
    expect(autosave.hasUnsaved()).toBe(false);
  });

  it("sends a change made during a save next, never at the same time", async () => {
    let active = 0;
    let most = 0;
    const save = vi.fn(async () => {
      most = Math.max(most, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      active -= 1;
    });
    const { autosave } = setup(save);
    autosave.markChanged();
    await vi.advanceTimersByTimeAsync(600);
    autosave.markChanged();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });

  it("starts at once when flushed, and waits for everything", async () => {
    const save = vi.fn(async () => {});
    const { autosave } = setup(save);
    autosave.markChanged();
    const done = autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(await done).toBe(true);
    expect(await autosave.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("tries again by itself after losing the connection", async () => {
    const save = vi.fn(async () => {}).mockRejectedValueOnce("offline");
    const { autosave, states } = setup(save);
    autosave.markChanged();
    expect(await autosave.flush()).toBe(false);
    expect(states.at(-1)).toBe("offline");
    expect(autosave.hasUnsaved()).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(states.at(-1)).toBe("saved");
  });

  it("stops after a conflict until the edits are discarded", async () => {
    const save = vi.fn(async () => {}).mockRejectedValueOnce("conflict");
    const { autosave, states } = setup(save);
    autosave.markChanged();
    await autosave.flush();
    autosave.markChanged();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await autosave.flush()).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
    expect(states.at(-1)).toBe("conflict");
    autosave.discard();
    autosave.markChanged();
    expect(await autosave.flush()).toBe(true);
  });

  it("does not bring back discarded edits when a running save fails", async () => {
    let fail: (failure: SaveFailure) => void = () => {};
    const { autosave, states } = setup(() => new Promise((_, reject) => { fail = reject; }));
    autosave.markChanged();
    const done = autosave.flush();
    autosave.discard();
    fail("offline");
    expect(await done).toBe(false);
    expect(autosave.hasUnsaved()).toBe(false);
    expect(states.at(-1)).toBe("saved");
  });
});
