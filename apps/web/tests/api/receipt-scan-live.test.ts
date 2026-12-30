import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { ReceiptLine } from "@pantry/shared/receipt";
import { config } from "dotenv";
import sharp from "sharp";
import { expect, it, vi } from "vitest";

import { readReceipt } from "@/services/receipt-scan-service";
import { drawReceipt, testReceipts, type TestReceipt } from "../fixtures/receipts";

vi.mock("@/lib/prisma", () => ({ prisma: { receiptCorrection: { findMany: async () => [] } } }));

/** Set PANTRY_LIVE_TEST to 1 to read every made-up receipt, or to part of one's name. Each one is a paid AI call. */
const wanted = process.env.PANTRY_LIVE_TEST;
const chosen = testReceipts.filter(({ id }) => wanted === "1" || (wanted && id.includes(wanted)));

/** What was read wrongly, leaving out anything already flagged for the person to check. */
function misreads({ store, items = [], leftOut = [], doubtful = [] }: TestReceipt, scan: { store: string | null; lines: ReceiptLine[] }): string[] {
  const food = scan.lines.filter(({ kind }) => kind === "food");
  const used = new Set<ReceiptLine>();
  const problems = store?.test(scan.store ?? "") ? [] : [`store read as ${scan.store}`];
  for (const item of items) {
    const line = food.find((entry) => item.text.test(entry.text) && !used.has(entry));
    if (!line) {
      problems.push(`missing ${item.text}`);
      continue;
    }
    used.add(line);
    const size = line.packageQuantity ? `${line.packageQuantity} ${line.packageUnit}` : undefined;
    const said = `${line.text} → ${line.name}, ${line.quantity} ${line.unit} ${size ?? ""}${line.check ? ` [check ${line.check}]` : ""}`;
    if (!item.name.test(line.name)) { problems.push(`${line.check ? "flagged" : "WRONG"} name: ${said}`); }
    if (line.quantity !== item.quantity || (item.unit && line.unit !== item.unit) || (size !== item.size && !(item.isSizeOptional && !size))) {
      problems.push(`${line.check ? "flagged" : "WRONG"} amount: ${said}`);
    }
  }
  for (const line of food.filter((entry) => !used.has(entry))) {
    const isDoubtful = doubtful.some((text) => text.test(line.text)) && line.check === "name";
    if (!isDoubtful) { problems.push(`${line.check ? "flagged" : "WRONG"} extra: ${line.text} → ${line.name}`); }
  }
  for (const text of leftOut) {
    if (!scan.lines.some((line) => line.kind !== "food" && text.test(line.text))) { problems.push(`not shown as left out: ${text}`); }
  }
  for (const text of doubtful) {
    if (!scan.lines.some((line) => (line.kind === "unreadable" || line.check === "name") && text.test(line.text))) { problems.push(`not flagged: ${text}`); }
  }
  return problems;
}

function printLines(lines: ReceiptLine[]) {
  for (const line of lines) {
    process.stdout.write(`    ${line.kind}${line.check ? `/${line.check}` : ""} | ${line.text} | ${line.printedAmount} | ${line.name} | ${line.quantity} ${line.unit} | ${line.packageQuantity ?? ""} ${line.packageUnit ?? ""} | ${line.brand ?? ""} | ${line.location ?? ""}\n`);
  }
}

it.skipIf(!chosen.length)("reads made-up receipts through Gemini", async () => {
  config({ path: resolve(process.cwd(), ".env"), quiet: true });
  const reports = await Promise.all(chosen.map(async (receipt) => {
    const images = await Promise.all(receipt.photos.map(async ({ lines, look }) =>
      ({ mimeType: "image/jpeg" as const, data: (await drawReceipt(lines, look)).toString("base64") })));
    const startedAt = Date.now();
    const scan = await readReceipt("live-test", { images }).catch((error: { code?: string }) => error.code ?? String(error));
    const problems = typeof scan === "string"
      ? receipt.isNotReceipt && scan === "not_receipt" ? [] : [`failed: ${scan}`]
      : receipt.isNotReceipt ? ["read as a receipt"] : misreads(receipt, scan);
    return { id: receipt.id, seconds: Math.round((Date.now() - startedAt) / 1000), problems, scan };
  }));
  for (const { id, seconds, problems, scan } of reports) {
    process.stdout.write(`\n${id} (${seconds} s)\n${problems.map((problem) => `  ${problem}\n`).join("") || "  all correct\n"}`);
    if (typeof scan !== "string") {
      printLines(scan.lines);
    }
  }
  expect(reports.flatMap(({ problems }) => problems).filter((problem) => /^WRONG|^failed|^missing|^not/u.test(problem))).toEqual([]);
}, 120_000);

/** Set PANTRY_RECEIPT_FOLDER to a folder of real photos, outside the repository, to print what is read from each one. */
const folder = process.env.PANTRY_RECEIPT_FOLDER;

it.skipIf(!folder)("reads real receipt photos through Gemini", async () => {
  config({ path: resolve(process.cwd(), ".env"), quiet: true });
  const names = (await readdir(folder!)).filter((name) => /\.jpe?g$/iu.test(name)).sort();
  await Promise.all(names.map(async (name) => {
    // The app sends photos this size.
    const photo = await sharp(await readFile(join(folder!, name))).rotate()
      .resize(3000, 3000, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    const startedAt = Date.now();
    const scan = await readReceipt("live-test", { images: [{ mimeType: "image/jpeg", data: photo.toString("base64") }] });
    process.stdout.write(`\n${name} (${Math.round((Date.now() - startedAt) / 1000)} s), store: ${scan.store}\n`);
    printLines(scan.lines);
  }));
}, 120_000);
