import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, run, rateLimit, access, match, save } = vi.hoisted(() => ({
  auth: vi.fn(), run: vi.fn(), rateLimit: vi.fn(), access: vi.fn(), match: vi.fn(), save: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireAuth: auth }));
vi.mock("@/lib/import-access", () => ({ importAccessResponse: access }));
vi.mock("@/lib/import-rate-limit", () => ({ checkImportRateLimit: rateLimit }));
vi.mock("@/services/synchronous-import-service", () => ({
  readReceiptSynchronously: run, ImportDeadlineError: class ImportDeadlineError extends Error {},
}));
vi.mock("@/services/receipt-save-service", () => ({ matchReceiptRows: match, saveReceipt: save }));

import { POST as saveRoute } from "@/app/api/pantry-items/from-receipt/route";
import { POST as matchRoute } from "@/app/api/receipt-scans/matches/route";
import { POST as scanRoute } from "@/app/api/receipt-scans/route";
import { PantryImportError } from "@/services/pantry-extraction-service";

const image = { mimeType: "image/jpeg", data: Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString("base64") };
const request = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const saveBody = {
  scanId: "11111111-1111-4111-8111-111111111111", store: null, corrections: [],
  items: [{ rowId: 0, name: "Rice", quantity: "1", unit: "", packageQuantity: null, packageUnit: null, location: null, expiresOn: null }],
};

beforeEach(() => {
  vi.resetAllMocks();
  auth.mockResolvedValue({ user: { id: "user-1" }, response: null });
  rateLimit.mockResolvedValue({ status: "allowed" });
  access.mockResolvedValue(null);
});

it.each([["scan", scanRoute], ["match", matchRoute], ["save", saveRoute]])("%s needs a signed-in account", async (_name, route) => {
  auth.mockResolvedValue({ user: null, response: Response.json({ error: "Unauthorized" }, { status: 401 }) });
  expect((await route(request({}))).status).toBe(401);
});

it.each([["scan", scanRoute], ["match", matchRoute], ["save", saveRoute]])("%s refuses a malformed body", async (_name, route) => {
  expect((await route(request("{"))).status).toBe(400);
  expect((await route(request({ images: [], rows: [{}], items: [] }))).status).toBe(400);
  expect([run, match, save].every((mock) => mock.mock.calls.length === 0)).toBe(true);
});

describe("POST /api/receipt-scans", () => {
  it("reads several photos as one import", async () => {
    run.mockResolvedValue({ store: "Test", lines: [] });
    const response = await scanRoute(request({ images: [image, image] }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ scan: { store: "Test", lines: [] } });
    expect(rateLimit).toHaveBeenCalledTimes(1);
  });

  it("refuses too many photos or a false image without using the allowance", async () => {
    expect((await scanRoute(request({ images: Array(5).fill(image) }))).status).toBe(400);
    expect((await scanRoute(request({ images: [{ ...image, data: Buffer.from("hello").toString("base64") }] }))).status).toBeGreaterThanOrEqual(400);
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("refuses an account without Plus first", async () => {
    access.mockResolvedValue(Response.json({ code: "PLUS_REQUIRED" }, { status: 403 }));
    expect((await scanRoute(request({ images: [image] }))).status).toBe(403);
    expect(rateLimit).not.toHaveBeenCalled();
  });

  it("explains that the photo is not a receipt", async () => {
    run.mockRejectedValue(new PantryImportError("not_receipt"));
    const response = await scanRoute(request({ images: [image] }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: "NOT_RECEIPT", error: expect.stringMatching(/receipt/u) });
  });
});

describe("saving", () => {
  it("returns what was saved", async () => {
    const result = { added: 1, updated: 0, tickedOff: 0 };
    save.mockResolvedValue(result);
    const response = await saveRoute(request(saveBody));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(result);
  });

  it("reports a failure without details", async () => {
    save.mockRejectedValue(new Error("secret detail"));
    const response = await saveRoute(request(saveBody));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
  });
});
