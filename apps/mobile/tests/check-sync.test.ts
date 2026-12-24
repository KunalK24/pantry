import assert from "node:assert/strict";
import { test } from "node:test";

import { createCheckSync, type CheckFailure } from "../../../packages/shared/src/check-sync.ts";

class FakeError extends Error {
  readonly failure: CheckFailure;

  constructor(failure: CheckFailure) {
    super(failure);
    this.failure = failure;
  }
}

function setup(failures: (CheckFailure | null)[] = []) {
  const saved: [string, boolean][] = [];
  let reloads = 0;
  let activeSaves = 0;
  let mostActiveSaves = 0;
  let pending: ReadonlyMap<string, boolean> = new Map();
  const sync = createCheckSync({
    async saveCheck(lineKey, checked) {
      activeSaves += 1;
      mostActiveSaves = Math.max(mostActiveSaves, activeSaves);
      await new Promise((resolve) => setImmediate(resolve));
      activeSaves -= 1;
      const failure = failures.shift();
      if (failure) throw new FakeError(failure);
      saved.push([lineKey, checked]);
    },
    async reloadList() { reloads += 1; },
    classifyError: (error) => error instanceof FakeError ? error.failure : "rejected",
    onPendingChange: (next) => { pending = next; },
  });
  return { sync, saved, pending: () => [...pending], reloads: () => reloads, mostActiveSaves: () => mostActiveSaves };
}

test("shows ticks at once and saves rapid ticks one at a time", async () => {
  const { sync, saved, pending, mostActiveSaves } = setup();
  sync.set("rice", true);
  const first = sync.flush();
  sync.set("oats", true);
  const second = sync.flush();
  assert.deepEqual(pending(), [["rice", true], ["oats", true]]);

  assert.equal((await first).status, "saved");
  await second;
  assert.deepEqual(saved, [["rice", true], ["oats", true]]);
  assert.equal(mostActiveSaves(), 1);
  assert.deepEqual(pending(), []);
});

test("saves the last state when an item is tapped again during its save", async () => {
  const { sync, saved } = setup();
  sync.set("rice", true);
  const flush = sync.flush();
  sync.set("rice", false);
  await flush;
  assert.deepEqual(saved, [["rice", true], ["rice", false]]);
});

test("reloads and repeats a tick after another device changed the list", async () => {
  const { sync, saved, reloads } = setup(["conflict", "conflict"]);
  sync.set("rice", true);
  assert.deepEqual(await sync.flush(), { status: "saved", hasReloaded: true });
  assert.equal(reloads(), 2);
  assert.deepEqual(saved, [["rice", true]]);
});

test("drops a tick for an item that no longer exists and saves the rest", async () => {
  const { sync, saved } = setup(["missing"]);
  sync.set("rice", true);
  sync.set("oats", true);
  assert.equal((await sync.flush()).status, "saved");
  assert.deepEqual(saved, [["oats", true]]);
});

test("keeps ticks while offline and saves them on the next attempt", async () => {
  const { sync, saved, pending } = setup(["offline"]);
  sync.set("rice", true);
  assert.equal((await sync.flush()).status, "offline");
  assert.deepEqual(pending(), [["rice", true]]);

  assert.equal((await sync.flush()).status, "saved");
  assert.deepEqual(saved, [["rice", true]]);
  assert.deepEqual(pending(), []);
});

test("gives up on endless conflicts and rejected saves without losing the error", async () => {
  const conflicts = setup(Array(10).fill("conflict"));
  conflicts.sync.set("rice", true);
  assert.equal((await conflicts.sync.flush()).status, "rejected");
  assert.equal(conflicts.reloads(), 5);
  assert.deepEqual(conflicts.pending(), []);

  const rejected = setup(["rejected"]);
  rejected.sync.set("rice", true);
  const result = await rejected.sync.flush();
  assert.equal(result.status, "rejected");
  assert.ok(result.error instanceof FakeError);
});
