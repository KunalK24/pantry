import assert from "node:assert/strict";
import { test } from "node:test";

import { formatCountdown, stepTimers } from "../src/recipes/step-timers.ts";

const cases: [string, [number, string][]][] = [
  ["Simmer for 20 minutes.", [[1200, "20 min"]]],
  ["Bake 20-25 minutes until golden.", [[1200, "20 min"]]],
  ["Bake at 350°F for 20 to 25 mins", [[1200, "20 min"]]],
  ["Roast for 1 hour and 30 minutes", [[5400, "1 hr 30 min"]]],
  ["Braise 1 1/2 hours", [[5400, "1 hr 30 min"]]],
  ["Braise 1½ hours", [[5400, "1 hr 30 min"]]],
  ["Chill for half an hour", [[1800, "30 min"]]],
  ["Rest for an hour", [[3600, "1 hr"]]],
  ["Cook 45 minutes to 1 hour", [[2700, "45 min"]]],
  ["Toast 30 seconds, then simmer five more minutes", [[30, "30 sec"], [300, "5 min"]]],
  ["Let the dough have a 5-minute rest", [[300, "5 min"]]],
  ["Simmer 30 minutes, stirring every 5 minutes", [[1800, "30 min"]]],
  ["Sear 3 minutes, flip, sear 3 minutes", [[180, "3 min"]]],
  ["Add 2 cups of flour and 3 eggs.", []],
  ["Heat the oven to 350°F.", []],
  ["Leave a minimum of 2 inches", []],
  ["Soak for 48 hours", []],
];
for (const [step, expected] of cases) {
  test(step, () => assert.deepEqual(stepTimers(step).map(({ seconds, label }) => [seconds, label]), expected));
}

test("counts down with hours only when needed", () => {
  assert.equal(formatCountdown(65), "1:05");
  assert.equal(formatCountdown(3900), "1:05:00");
});
