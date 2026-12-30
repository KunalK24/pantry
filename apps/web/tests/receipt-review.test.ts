import {
  changeReceiptRow, groupReceiptRows, isReceiptMatches, isReceiptScanResponse, isRowUncertain, matchesForRows, printedLineText, receiptAmountText,
  receiptMatchRequest, receiptRowError, receiptRowNote, receiptRows, receiptSavedText, receiptSaveRequest, rowLocation, rowPantryTarget, rowUseBy,
  type ReceiptLine, type ReceiptMatches,
} from "@pantry/shared/receipt";
import { usualLocation } from "@pantry/shared/shelf-life";
import { describe, expect, it } from "vitest";

const line = (id: number, change: Partial<ReceiptLine> = {}): ReceiptLine => ({
  id, text: `LINE ${id}`, printedAmount: "", timesPrinted: 1, kind: "food", leftOutReason: null, name: "Rice", check: null, quantity: "1",
  unit: "bag", brand: null, packageQuantity: null, packageUnit: null, location: null, remembered: null, ...change,
});
const rowsOf = (...lines: ReceiptLine[]) => receiptRows({ store: "Test", lines });
const today = "2026-12-29";
const matches: ReceiptMatches = {
  rows: [{ id: 0, pantry: [{ id: "p1", name: "Rice", quantity: "2", unit: "bag", location: "Pantry", expiresOn: null }], suggestedId: "p1" }],
  list: { id: "l1", name: "Weekly shop", items: [{ rowId: 0, lineKey: "rice", purchaseInstanceId: "i1", name: "Rice" }] },
};
const save = (rows: ReturnType<typeof rowsOf>, isTickingOff = true) =>
  receiptSaveRequest({ scanId: "scan", store: "Test", rows, matches, isTickingOff, today });

describe("reviewing a receipt", () => {
  it("ticks everything recognised and groups the rest", () => {
    const rows = rowsOf(line(0), line(1, { check: "name" }), line(2, { kind: "unreadable", name: "" }), line(3, { kind: "leftOut", leftOutReason: "nonfood" }));
    expect(rows.map(({ selected }) => selected)).toEqual([true, true, false, false]);
    const groups = groupReceiptRows(rows);
    expect([groups.check, groups.ready, groups.leftOut].map((group) => group.map(({ id }) => id))).toEqual([[1, 2], [0], [3]]);
    expect(receiptRowNote(rows[3])).toBe("Not food");
  });

  it("clears a doubt when it is confirmed or corrected, without moving the line", () => {
    const [row] = rowsOf(line(0, { check: "name" }));
    expect(isRowUncertain(row)).toBe(true);
    for (const change of [{ isConfirmed: true }, { name: "Brown Rice" }]) {
      const changed = changeReceiptRow(row, change);
      expect(isRowUncertain(changed)).toBe(false);
      expect(groupReceiptRows([changed]).check).toHaveLength(1);
    }
  });

  it("selects an unreadable line once it is named", () => {
    const [row] = rowsOf(line(0, { kind: "unreadable", name: "" }));
    expect(changeReceiptRow(row, { name: "T" }).selected).toBe(true);
  });

  it("works out where food goes and how long it keeps, until someone chooses", () => {
    const [row] = rowsOf(line(0, { name: "Milk", location: "Fridge", unit: "" }));
    expect(rowLocation(row)).toBe("Fridge");
    expect(rowUseBy(row, today) > today).toBe(true);
    expect(rowUseBy(changeReceiptRow(row, { expiresOn: "" }), today)).toBe("");
    expect(rowLocation(changeReceiptRow(row, { location: "" }))).toBe("");
    expect(usualLocation("Milk")).toBe("Fridge");
    expect(usualLocation("Mystery")).toBeNull();
  });

  it("stops lines that cannot be saved", () => {
    const [row] = rowsOf(line(0));
    expect(receiptRowError(row)).toBeNull();
    expect(receiptRowError({ ...row, name: " " })).toMatch(/name/u);
    expect(receiptRowError({ ...row, packageQuantity: "16" })).toMatch(/size and its unit/u);
    expect(receiptRowError({ ...row, packageQuantity: "abc", packageUnit: "oz" })).toMatch(/number/u);
  });

  it("adds to the suggested pantry item unless someone prefers a new one", () => {
    const [row] = rowsOf(line(0));
    expect(save([row]).items[0]).toMatchObject({ pantryItemId: "p1" });
    expect(save([changeReceiptRow(row, { pantryItemId: "" })]).items[0]).not.toHaveProperty("pantryItemId");
  });

  it("drops matches for a line that has changed since", () => {
    const rows = rowsOf(line(0));
    const asked = receiptMatchRequest(rows);
    const edited = [changeReceiptRow(rows[0], { name: "Beans" })];
    expect(rowPantryTarget(edited[0], matchesForRows(matches, asked, receiptMatchRequest(edited)))).toBeNull();
    expect(matchesForRows(matches, asked, asked)).toEqual(matches);
  });

  it("ticks off only selected lines, and only when asked", () => {
    const rows = rowsOf(line(0));
    expect(save(rows).groceryList).toEqual({ id: "l1", ticks: [{ rowId: 0, lineKey: "rice", purchaseInstanceId: "i1" }] });
    expect(save(rows, false)).not.toHaveProperty("groceryList");
    expect(save([{ ...rows[0], selected: false }])).not.toHaveProperty("groceryList");
  });

  it("remembers only real decisions", () => {
    const rows = rowsOf(line(0), line(1), line(2, { check: "name" }), line(3), line(4, { kind: "leftOut", leftOutReason: "nonfood", name: "Gum" }), line(5, { kind: "leftOut", leftOutReason: "fee" }));
    expect(save([
      rows[0], changeReceiptRow(rows[1], { name: "Beans" }), changeReceiptRow(rows[2], { isConfirmed: true }),
      changeReceiptRow(rows[3], { selected: false }), changeReceiptRow(rows[4], { selected: true }), rows[5],
    ]).corrections).toEqual([
      { receiptText: "LINE 1", name: "Beans", isLeftOut: false }, { receiptText: "LINE 2", name: "Rice", isLeftOut: false },
      { receiptText: "LINE 3", name: "Rice", isLeftOut: true }, { receiptText: "LINE 4", name: "Gum", isLeftOut: false },
    ]);
  });

  it("remembers the unit, size and place someone changed, but not how many they bought", () => {
    const rows = rowsOf(line(0), line(1), line(2, { packageQuantity: "5", packageUnit: "lb", location: "Pantry" }), line(3, { check: "name" }));
    expect(save([
      changeReceiptRow(rows[0], { quantity: "3", expiresOn: "2027-01-05" }),
      changeReceiptRow(rows[1], { unit: "box", packageQuantity: "2.5", packageUnit: "lb", location: "Garage" }),
      changeReceiptRow(rows[2], { packageQuantity: "", packageUnit: "", location: "Pantry" }),
      changeReceiptRow(rows[3], { location: "" }),
    ]).corrections).toEqual([
      { receiptText: "LINE 1", name: "Rice", isLeftOut: false, unit: "box", packageQuantity: "2.5", packageUnit: "lb", location: "Garage" },
      { receiptText: "LINE 2", name: "Rice", isLeftOut: false, packageQuantity: "", packageUnit: "" },
      // The name was in doubt and nobody confirmed it, so it is asked about again.
      { receiptText: "LINE 3", name: "", isLeftOut: false, location: "" },
    ]);
  });

  it("does not remember a line with too little wording to know again", () => {
    const rows = rowsOf(line(0, { text: "355ML" }), line(1, { text: "M?? ?LK" }), line(2, { text: "HAM 2LB" }));
    expect(save(rows.map((row) => changeReceiptRow(row, { name: "Something" }))).corrections.map(({ receiptText }) => receiptText)).toEqual(["HAM 2LB"]);
  });

  it("starts a line left out last time unticked, with a reason", () => {
    const [row] = rowsOf(line(0, { remembered: "leftOut" }));
    expect(row.selected).toBe(false);
    expect(receiptRowNote(row)).toMatch(/last time/u);
  });

  it("words amounts and results plainly", () => {
    const [row] = rowsOf(line(0, { packageQuantity: "16", packageUnit: "oz", printedAmount: "1 @ 2.00", timesPrinted: 2 }));
    expect(receiptAmountText(row)).toBe("1 bag (16 oz)");
    expect(receiptAmountText({ ...row, quantity: "2" })).toBe("2 bags (16 oz)");
    expect(printedLineText(row.line)).toBe("LINE 0 · 1 @ 2.00 · printed 2 times");
    expect(receiptSavedText({ added: 1, updated: 2, tickedOff: 1 }))
      .toBe("1 item added to your pantry. 2 items you already had were topped up. 1 item ticked off your grocery list.");
  });

  it("checks what the server sends", () => {
    expect(isReceiptScanResponse({ scan: { store: null, lines: [line(0)] } })).toBe(true);
    expect(isReceiptScanResponse({ scan: { store: null, lines: [{ ...line(0), kind: "odd" }] } })).toBe(false);
    expect(isReceiptMatches(matches)).toBe(true);
    expect(isReceiptMatches({ rows: [{}], list: null })).toBe(false);
  });
});
