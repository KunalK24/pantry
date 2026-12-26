import assert from "node:assert/strict";
import { test } from "node:test";

import { matchPhotoAmounts, photoFillNote } from "../../../packages/shared/src/photo-amounts.ts";

const trip = [
  { lineKey: "avocado", name: "Avocado" },
  { lineKey: "basil", name: "Basil" },
  { lineKey: "tomatoes", name: "Cherry tomatoes" },
  { lineKey: "milk", name: "Milk" },
];

test("fills amounts from photo names that carry brands and plurals", () => {
  const result = matchPhotoAmounts(trip, [
    { name: "Hass Avocados", quantity: "3" },
    { name: "Sun Gold Cherry Tomato", quantity: "1", unit: "pint" },
    { name: "Organic Basil", quantity: "1", unit: "bunch" },
  ]);
  assert.deepEqual(new Map(result.amounts.map(({ lineKey, quantity, unit }) => [lineKey, `${quantity} ${unit}`.trim()])), new Map([
    ["tomatoes", "1 pint"], ["basil", "1 bunch"], ["avocado", "3"],
  ]));
  assert.equal(result.amounts.length, 3);
  assert.deepEqual(result.notOnTrip, []);
});

test("never fills an item from a photo name missing one of its words", () => {
  const result = matchPhotoAmounts(trip, [{ name: "Tomatoes", quantity: "4" }]);
  assert.deepEqual(result.amounts, []);
  assert.deepEqual(result.notOnTrip, ["Tomatoes"]);
});

test("uses each photo item once and prefers the closest name", () => {
  const result = matchPhotoAmounts([
    { lineKey: "milk", name: "Milk" },
    { lineKey: "oat", name: "Oat milk" },
  ], [{ name: "Oat Milk", quantity: "1", unit: "carton" }, { name: "Whole Milk", quantity: "1", unit: "gallon" }]);
  assert.deepEqual(new Map(result.amounts.map((amount) => [amount.lineKey, amount.unit])), new Map([["oat", "carton"], ["milk", "gallon"]]));
});

test("reports items seen without an amount and photo items not on the trip", () => {
  const result = matchPhotoAmounts(trip, [{ name: "Milk" }, { name: "Bananas", quantity: "6" }]);
  assert.deepEqual(result.amounts, []);
  assert.deepEqual(result.seenWithoutAmount, ["milk"]);
  assert.deepEqual(result.notOnTrip, ["Bananas"]);
});

test("sums up what the photo filled in, missed, and showed besides", () => {
  const photo = [{ name: "Avocado", quantity: "3" }, { name: "Milk" }, { name: "Bananas", quantity: "6" }];
  assert.equal(photoFillNote(trip, matchPhotoAmounts(trip, photo)),
    "Filled in amounts for Avocado. Couldn’t count Milk. Not on this trip: Bananas.");
  assert.equal(photoFillNote(trip, matchPhotoAmounts(trip, [])), "No amounts could be read for items on this trip.");
});
