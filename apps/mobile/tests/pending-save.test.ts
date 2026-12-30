import assert from "node:assert/strict";
import { test } from "node:test";

import { hasPendingPlanSave, planSavesFinished, trackPlanSave } from "../src/meal-planner/pending-save.ts";

test("waits for every plan save, including one that starts while waiting", async () => {
  await planSavesFinished();
  const finishFirst = trackPlanSave();
  assert.equal(hasPendingPlanSave(), true);
  let isDone = false;
  const waiting = planSavesFinished().then(() => { isDone = true; });

  const finishSecond = trackPlanSave();
  finishFirst();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(isDone, false);

  finishSecond();
  finishSecond();
  await waiting;
  assert.equal(hasPendingPlanSave(), false);
});
