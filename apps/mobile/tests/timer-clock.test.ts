import assert from "node:assert/strict";
import { test } from "node:test";

import { changeMinutes, startClock, timeLeft, togglePause } from "../src/recipes/timer-clock.ts";

const MINUTE = 60_000;

test("a paused timer keeps its time and continues from there", () => {
  const paused = togglePause(startClock(10 * MINUTE, 0), 4 * MINUTE);
  assert.equal(timeLeft(paused, 60 * MINUTE), 6 * MINUTE);
  const resumed = togglePause(paused, 60 * MINUTE);
  assert.equal(resumed.endsAt, 66 * MINUTE);
  assert.equal(resumed.pausedLeft, null);
});

test("minutes can go up or down, running or paused", () => {
  const running = startClock(10 * MINUTE, 0);
  assert.equal(timeLeft(changeMinutes(running, -1, MINUTE), MINUTE), 8 * MINUTE);
  assert.equal(timeLeft(changeMinutes(running, 1, MINUTE), MINUTE), 10 * MINUTE);
  const paused = changeMinutes(togglePause(running, MINUTE), -1, 5 * MINUTE);
  assert.equal(paused.pausedLeft, 8 * MINUTE);
});

test("taking off a minute never ends a timer", () => {
  const clock = startClock(MINUTE, 0);
  assert.equal(changeMinutes(clock, -1, 0), clock);
});

test("an ended timer can get another minute but not be paused", () => {
  const clock = startClock(MINUTE, 0);
  assert.equal(togglePause(clock, 5 * MINUTE), clock);
  assert.equal(changeMinutes(clock, 1, 5 * MINUTE).endsAt, 6 * MINUTE);
});
