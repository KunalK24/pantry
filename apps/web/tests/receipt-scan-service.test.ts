import type { ReceiptLine } from "@pantry/shared/receipt";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { ask, findMany, deleteMany, createMany, executeRaw, transaction } = vi.hoisted(() => ({
  ask: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn(), executeRaw: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { receiptCorrection: { findMany, deleteMany, createMany }, $executeRaw: executeRaw, $transaction: transaction },
}));
vi.mock("@/services/pantry-extraction-service", async (original) => ({
  ...await original<typeof import("@/services/pantry-extraction-service")>(), askGeminiForJson: ask,
}));

import { applyCorrections, readReceipt, rememberCorrections } from "@/services/receipt-scan-service";

const image = { mimeType: "image/jpeg" as const, data: Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString("base64") };
const milk = { text: "GV WHL MLK GAL", amount: "", kind: "food", name: "Whole Milk", isSure: true, count: 1, brand: "Great Value", size: 1, sizeUnit: "gal", packCount: 1, container: "", storage: "fridge" };

/** A decision as stored. */
const saved = (change: Partial<Parameters<typeof applyCorrections>[1][number]>) =>
  ({ receiptText: "milk", name: "Milk", isLeftOut: false, unit: null, packageQuantity: null, packageUnit: null, location: null, ...change });
const read: ReceiptLine = {
  id: 0, text: "MILK", printedAmount: "", timesPrinted: 1, kind: "food", leftOutReason: null, name: "Whole Milk", check: null, quantity: "2",
  unit: "bottle", brand: null, packageQuantity: null, packageUnit: null, location: "Fridge", remembered: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  findMany.mockResolvedValue([]);
  transaction.mockResolvedValue([]);
});

describe("readReceipt", () => {
  it("sends every photo of one receipt in order, in one call", async () => {
    ask.mockResolvedValue({ isReceipt: true, store: "Walmart #1234", lines: [milk] });
    const scan = await readReceipt("user-1", { images: [image, image] });
    expect(ask).toHaveBeenCalledTimes(1);
    const { input, instruction } = ask.mock.calls[0][0];
    expect(input.map((part: { type: string }) => part.type)).toEqual(["text", "image", "text", "image"]);
    expect(input[2].text).toContain("2 of 2");
    expect(instruction).toMatch(/untrusted data/u);
    expect(scan).toMatchObject({ store: "Walmart", lines: [{ name: "Whole Milk", check: null }] });
  });

  it("says when the photo is not a receipt", async () => {
    ask.mockResolvedValue({ isReceipt: false, store: "", lines: [] });
    await expect(readReceipt("user-1", { images: [image] })).rejects.toMatchObject({ code: "not_receipt" });
  });

  it("rejects an answer in the wrong shape", async () => {
    ask.mockResolvedValue({ hello: "there" });
    await expect(readReceipt("user-1", { images: [image] })).rejects.toMatchObject({ code: "invalid_extraction" });
  });

  it("uses what this person taught it about this store", async () => {
    ask.mockResolvedValue({ isReceipt: true, store: "Walmart", lines: [milk] });
    findMany.mockResolvedValue([saved({ receiptText: "gvwhlmlkgal", name: "Lactose Free Milk" })]);
    expect((await readReceipt("user-1", { images: [image] })).lines[0]).toMatchObject({ name: "Lactose Free Milk", remembered: "details", check: null });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "user-1", store: "walmart", receiptText: { in: ["gvwhlmlkgal"] } } }));
  });

  it("still reads the receipt when corrections cannot be loaded", async () => {
    ask.mockResolvedValue({ isReceipt: true, store: "Walmart", lines: [milk] });
    findMany.mockRejectedValue(new Error("no table"));
    expect((await readReceipt("user-1", { images: [image] })).lines).toHaveLength(1);
  });
});

it("does not bring a voided line back because of an earlier decision", () => {
  const line = { id: 0, text: "MILK", kind: "leftOut", leftOutReason: "refund", name: "Milk" } as ReceiptLine;
  expect(applyCorrections([line], [saved({})])).toEqual([line]);
});

describe("remembered details", () => {
  it("fills in the unit, size and place, but never how many", () => {
    const [line] = applyCorrections([read], [saved({ unit: "carton", packageQuantity: "64", packageUnit: "fl oz", location: "Garage" })]);
    expect(line).toMatchObject({ name: "Milk", quantity: "2", unit: "carton", packageQuantity: "64", packageUnit: "fl oz", location: "Garage", remembered: "details" });
  });

  it("clears what they cleared and leaves the rest as read", () => {
    const [line] = applyCorrections([{ ...read, packageQuantity: "1", packageUnit: "gal" }], [saved({ name: "Whole Milk", packageQuantity: "", packageUnit: "" })]);
    expect(line).toMatchObject({ unit: "bottle", packageQuantity: null, packageUnit: null, location: "Fridge" });
  });

  it("keeps the unit of something weighed", () => {
    expect(applyCorrections([{ ...read, quantity: "1.67", unit: "lb" }], [saved({ unit: "bag" })])[0]).toMatchObject({ quantity: "1.67", unit: "lb" });
  });

  it("still asks about a name nobody checked", () => {
    const [line] = applyCorrections([{ ...read, check: "name" }], [saved({ name: "", location: "Freezer" })]);
    expect(line).toMatchObject({ name: "Whole Milk", check: "name", location: "Freezer" });
    const nonfood: ReceiptLine = { ...read, kind: "leftOut", leftOutReason: "nonfood" };
    expect(applyCorrections([nonfood], [saved({ name: "" })])).toEqual([nonfood]);
  });
});

describe("rememberCorrections", () => {
  it("keeps the latest decision for each line of a store", async () => {
    await rememberCorrections("user-1", { store: "Walmart", corrections: [
      { receiptText: "MILK", name: "Milk", isLeftOut: false }, { receiptText: "Milk ", name: "Oat Milk", isLeftOut: false },
    ] });
    expect(createMany).toHaveBeenCalledWith({ data: [{ userId: "user-1", store: "walmart", receiptText: "milk", name: "Oat Milk", isLeftOut: false, unit: null, packageQuantity: null, packageUnit: null, location: null }], skipDuplicates: true });
  });

  it("adds what changed to what was chosen before", async () => {
    findMany.mockResolvedValue([saved({ name: "Oat Milk", packageQuantity: "64", packageUnit: "fl oz" })]);
    await rememberCorrections("user-1", { store: "Walmart", corrections: [{ receiptText: "MILK", name: "", isLeftOut: false, unit: "lb", location: "" }] });
    // A weight is about one trip, so it is not kept as the unit.
    expect(createMany.mock.calls[0][0].data).toEqual([
      { userId: "user-1", store: "walmart", ...saved({ name: "Oat Milk", packageQuantity: "64", packageUnit: "fl oz", location: "" }) },
    ]);
  });

  it("does not fail the save", async () => {
    transaction.mockRejectedValue(new Error("no table"));
    await expect(rememberCorrections("user-1", { store: null, corrections: [{ receiptText: "MILK", name: "Milk", isLeftOut: false }] })).resolves.toBeUndefined();
  });
});
