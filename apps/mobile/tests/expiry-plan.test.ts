import assert from "node:assert/strict";
import { test } from "node:test";

import { planExpiryReminders } from "../src/reminders/expiry-plan.ts";

const morning = new Date(2026, 11, 29, 9);
const at = (day: number, hour = 16) => new Date(2026, 11, day, hour).getTime();

test("reminds the afternoon before, once a day", () => {
  const plan = planExpiryReminders([
    { name: "Spinach", expiresOn: "2026-12-31" }, { name: "Milk", expiresOn: "2026-12-31" }, { name: "Rice", expiresOn: null },
  ], morning);
  assert.deepEqual(plan.map(({ date, body }) => [date.getTime(), body]), [[at(30), "Use by tomorrow: Spinach and Milk."]]);
});

test("mentions food on its day when the afternoon before has passed", () => {
  const plan = planExpiryReminders([{ name: "Fish", expiresOn: "2026-12-29" }, { name: "Eggs", expiresOn: "2026-12-30" }], morning);
  assert.deepEqual(plan.map(({ date, body }) => [date.getTime(), body]), [[at(29), "Use today: Fish. Use by tomorrow: Eggs."]]);
});

test("leaves out food past its date", () => {
  assert.deepEqual(planExpiryReminders([{ name: "Ham", expiresOn: "2026-12-28" }, { name: "Fish", expiresOn: "2026-12-29" }], new Date(at(29, 17))), []);
});

test("shortens long lists and keeps the soonest 30 days", () => {
  const many = ["Ham", "Milk", "Kale", "Eggs"].map((name) => ({ name, expiresOn: "2026-12-31" }));
  assert.equal(planExpiryReminders(many, morning)[0].body, "Use by tomorrow: Ham, Milk and 2 more.");
  const spread = Array.from({ length: 40 }, (_, day) => {
    const date = new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10);
    return { name: `Item ${day}`, expiresOn: date };
  });
  const plan = planExpiryReminders(spread.reverse(), morning);
  assert.equal(plan.length, 30);
  assert.equal(plan[0].body, "Use by tomorrow: Item 0.");
});
