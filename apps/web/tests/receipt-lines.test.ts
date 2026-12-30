import { describe, expect, it } from "vitest";

import { readPrintedAmount, receiptAnswerSchema, receiptStoreKey, receiptTextKey, toReceiptLines } from "@/lib/receipt-lines";

const read = (line: Record<string, unknown>) => ({
  text: "", amount: "", kind: "food", name: "", isSure: true, count: 1, brand: "", size: 0, sizeUnit: "", packCount: 1,
  container: "", storage: "", ...line,
});
const lines = (...entries: Record<string, unknown>[]) =>
  toReceiptLines(receiptAnswerSchema.parse({ isReceipt: true, store: "Test", lines: entries.map(read) }));
const amount = (line: Record<string, unknown>) => {
  const { quantity, unit, packageQuantity, packageUnit, check } = lines({ name: "Food", ...line })[0];
  return { quantity, unit, size: packageQuantity && `${packageQuantity} ${packageUnit}`, check };
};

describe("readPrintedAmount", () => {
  it.each([
    ["2 @ 3.99", { count: 2 }],
    ["2 @ 2/5.00", { count: 2 }],
    ["QTY 3", { count: 3 }],
    ["4 AT 1 FOR 0.86", { count: 4 }],
    ["3 X $1.25", { count: 3 }],
    ["1.24 lb @ 0.59/lb", { weight: "1.24", unit: "lb" }],
    ["1.24 lb @ $0.59 /lb", { weight: "1.24", unit: "lb" }],
    ["0.850 kg NET @ $5.90/kg", { weight: "0.85", unit: "kg" }],
    ["1.5 @ 3.99/lb", { weight: "1.5", unit: "lb" }],
  ])("reads %s", (printed, expected) => expect(readPrintedAmount(printed)).toEqual(expected));

  it.each(["", "3.99", "$0.59/lb", "@ 0.59/lb", "4011", "078742351865"])("does not take %j for an amount", (printed) => {
    expect(readPrintedAmount(printed)).toBeNull();
  });
});

describe("toReceiptLines", () => {
  it("keeps brand and size apart from the name", () => {
    expect(lines({ text: "GV WHL MLK GAL", name: "whole milk", brand: "Great Value", size: 1, sizeUnit: "gal", container: "jug", storage: "fridge" })[0])
      .toMatchObject({ name: "Whole Milk", brand: "Great Value", packageQuantity: "128", packageUnit: "fl oz", location: "Fridge", check: null, kind: "food" });
    expect(amount({ text: "ORG BABY SPNCH 5OZ", size: 5, sizeUnit: "oz", container: "bag" }))
      .toEqual({ quantity: "1", unit: "bag", size: "5 oz", check: null });
    expect(amount({ text: "KS EVOO 2L", size: 2, sizeUnit: "l", container: "bottle" }))
      .toEqual({ quantity: "1", unit: "bottle", size: "2 l", check: null });
  });

  it("measures liquids in fluid ounces", () => {
    expect(amount({ text: "Chicken Stock 32oz", name: "Chicken Stock", size: 32, sizeUnit: "oz" })).toMatchObject({ size: "32 fl oz" });
    expect(amount({ text: "CHKN 32OZ", name: "Chicken", size: 32, sizeUnit: "oz" })).toMatchObject({ size: "32 oz" });
  });

  it("ignores a size the receipt never printed", () => {
    expect(amount({ text: "HNZ KETCHUP", size: 32, sizeUnit: "oz", container: "bottle" })).toMatchObject({ size: null });
  });

  it("reads counts, dozens, half gallons and multi-packs", () => {
    expect(amount({ text: "LRG EGGS 1 DOZEN", size: 1, sizeUnit: "dozen" })).toMatchObject({ quantity: "12", unit: "" });
    expect(amount({ text: "EGGS 18CT", amount: "2 @ 5.00", count: 2, size: 18, sizeUnit: "ct" })).toMatchObject({ quantity: "36" });
    expect(amount({ text: "HG 2% MILK", size: 0.5, sizeUnit: "gal" })).toMatchObject({ size: "64 fl oz" });
    expect(amount({ text: "COKE 12PK 12OZ", size: 12, sizeUnit: "fl oz", packCount: 12, container: "can" }))
      .toMatchObject({ quantity: "12", unit: "can", size: "12 fl oz" });
  });

  it("counts a number of pieces once, however the AI reports it", () => {
    expect(amount({ text: "RED PEPPER 3PK", size: 3, sizeUnit: "ct", packCount: 3 })).toMatchObject({ quantity: "3" });
    expect(amount({ text: "FRUIT CUPS 4PK 4CT", size: 4, sizeUnit: "ct", packCount: 4 })).toMatchObject({ quantity: "16" });
  });

  it("trusts the printed amount over the AI and asks when they differ", () => {
    expect(amount({ text: "BANANAS", amount: "1.24 lb @ 0.59/lb", count: 59 })).toEqual({ quantity: "1.24", unit: "lb", size: null, check: null });
    expect(amount({ text: "YOGURT", amount: "4 @ 1.00", count: 7 })).toMatchObject({ quantity: "4", check: "amount" });
    expect(amount({ text: "YOGURT", amount: "", count: 4 })).toMatchObject({ quantity: "4", check: "amount" });
    expect(amount({ text: "PLU 4011 BANANAS", amount: "0.59", count: 1 })).toMatchObject({ quantity: "1", check: "amount" });
  });

  it("adds up a product printed more than once", () => {
    const result = lines(
      { text: "GRK YOGURT", name: "Greek Yogurt" }, { text: "BREAD", name: "Bread" }, { text: "GRK  YOGURT", name: "Greek Yogurt" },
      { text: "BANANAS", name: "Bananas", amount: "1.24 lb @ .59/lb" }, { text: "BANANAS", name: "Bananas", amount: "0.89 lb @ .59/lb" },
    );
    expect(result.map(({ name, quantity, timesPrinted }) => [name, quantity, timesPrinted]))
      .toEqual([["Greek Yogurt", "2", 2], ["Bread", "1", 1], ["Bananas", "2.13", 2]]);
    expect(new Set(result.map(({ id }) => id)).size).toBe(3);
  });

  it("flags doubtful names and never guesses at unreadable lines", () => {
    expect(lines({ text: "CHKN BR", name: "Chicken Breast", isSure: false })[0].check).toBe("name");
    expect(lines({ text: "M?? ?LK", name: "Milk", kind: "unreadable" })[0]).toMatchObject({ kind: "unreadable", name: "", text: "M?? ?LK" });
    expect(lines({ text: "XXQ", name: "" })[0].kind).toBe("unreadable");
    expect(lines({ text: "ZQ BRV PST 4T", name: "Zq Brv Pst 4t", isSure: false })[0]).toMatchObject({ kind: "unreadable", name: "" });
    expect(lines({ text: "SHALLOTS", name: "Shallots", isSure: false })[0]).toMatchObject({ kind: "food", check: "name" });
  });

  it("leaves out what is not food with a reason, and drops payment and personal lines", () => {
    const result = lines(
      { text: "TIDE PODS", name: "Laundry Pods", kind: "nonfood" }, { text: "VOID MILK", name: "Milk", kind: "refund" },
      { text: "MFR COUPON", kind: "discount" }, { text: "0000347999 / 347821", kind: "discount" }, { text: "CRV BOTTLE DEP", kind: "fee" },
      { text: "VISA ************1234", kind: "fee" }, { text: "SUBTOTAL", kind: "fee" }, { text: "MEMBER # 881234567", kind: "nonfood" },
      { text: "MILK 007874235186", name: "Milk", amount: "1 @ 3.99" },
    );
    expect(result.map(({ text, leftOutReason }) => [text, leftOutReason])).toEqual([
      ["TIDE PODS", "nonfood"], ["VOID MILK", "refund"], ["MFR COUPON", "discount"], ["CRV BOTTLE DEP", "fee"], ["MILK", null],
    ]);
    expect(JSON.stringify(result)).not.toMatch(/1234/u);
  });

  it("keeps a voided line apart from the same product bought again", () => {
    expect(lines({ text: "MILK", name: "Milk", kind: "refund" }, { text: "MILK", name: "Milk" }).map(({ kind }) => kind)).toEqual(["leftOut", "food"]);
  });

  it("leaves out something bought and then returned, and asks when only some came back", () => {
    const refund = { text: "RTN HUMMUS 300G", name: "Hummus", kind: "refund" };
    const hummus = { text: "HUMMUS 300G", name: "Hummus" };
    expect(lines(hummus, refund)[0]).toMatchObject({ kind: "leftOut", leftOutReason: "refund" });
    expect(lines(hummus, hummus, refund)[0]).toMatchObject({ kind: "food", quantity: "2", check: "amount" });
    // The AI already cancelled one, so the other was kept.
    expect(lines(hummus, { ...hummus, kind: "refund" }, refund)[0]).toMatchObject({ kind: "food", check: null });
  });

  it("survives odd fields in the answer", () => {
    const answer = receiptAnswerSchema.parse({ isReceipt: true, store: 4, lines: [{ text: "MILK", name: "Milk", kind: "dairy", count: "many", size: null }, 7] });
    expect(toReceiptLines(answer)).toMatchObject([{ kind: "unreadable", text: "MILK", quantity: "1" }]);
  });
});

it("matches the same line and chain however they were printed", () => {
  expect(receiptTextKey("GV WHL  MLK-GAL")).toBe(receiptTextKey("gv whl mlk gal"));
  expect(receiptStoreKey("Walmart Supercenter #1234")).toBe(receiptStoreKey("WALMART"));
  expect(receiptStoreKey("Costco Wholesale")).toBe("costco");
  expect(receiptStoreKey("Trader Joe's")).toBe("traderjoes");
  expect(receiptStoreKey(null)).toBe("");
});
