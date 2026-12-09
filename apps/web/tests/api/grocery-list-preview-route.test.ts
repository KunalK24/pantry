import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  previewGroceryList: vi.fn(),
}));
const errors = vi.hoisted(() => ({
  MissingList: class NamedGroceryListNotFoundError extends Error {},
  InvalidReference: class GroceryListPreviewReferenceError extends Error {},
  Limit: class GroceryListPreviewLimitError extends Error {},
}));

vi.mock("@/lib/auth", () => ({ requireAuth: mocks.requireAuth }));
vi.mock("@/services/grocery-list-preview-service", () => ({
  previewGroceryList: mocks.previewGroceryList,
  GroceryListPreviewReferenceError: errors.InvalidReference,
  GroceryListPreviewLimitError: errors.Limit,
}));
vi.mock("@/services/named-grocery-list-service", () => ({
  NamedGroceryListNotFoundError: errors.MissingList,
}));

import { POST } from "@/app/api/grocery-lists/[id]/preview/route";

const id = "cm42345678901234567890123";
const recipeId = "cm42345678901234567890124";
const context = { params: Promise.resolve({ id }) };
const body = {
  recipes: [{ recipeId, source: "MANUAL" }],
  selectedPantryItemIds: [],
  importedWeeklyPlanId: null,
};
const request = (input: unknown) => new Request("http://localhost/api/grocery-lists/preview", {
  method: "POST",
  body: JSON.stringify(input),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue({ user: { id: "user-1" }, response: null });
});

describe("POST /api/grocery-lists/[id]/preview", () => {
  it("returns an owned list preview without saving", async () => {
    const preview = { snapshot: { importedWeeklyPlanId: null, recipes: body.recipes, items: [] }, lines: [], recommendations: [] };
    mocks.previewGroceryList.mockResolvedValue(preview);
    const response = await POST(request(body), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(preview);
    expect(mocks.previewGroceryList).toHaveBeenCalledWith("user-1", id, body);
  });

  it("requires authentication and valid IDs", async () => {
    const unauthorized = new Response(null, { status: 401 });
    mocks.requireAuth.mockResolvedValue({ user: null, response: unauthorized });
    expect((await POST(request(body), context)).status).toBe(401);
    mocks.requireAuth.mockResolvedValue({ user: { id: "user-1" }, response: null });
    expect((await POST(request(body), { params: Promise.resolve({ id: "invalid" }) })).status).toBe(404);
    expect((await POST(request({ ...body, recipes: [{ recipeId: "invalid", source: "MANUAL" }] }), context)).status).toBe(400);
    expect(mocks.previewGroceryList).not.toHaveBeenCalled();
  });

  it("reports unknown account records and missing lists without mutation", async () => {
    mocks.previewGroceryList.mockRejectedValueOnce(new errors.InvalidReference());
    expect((await POST(request(body), context)).status).toBe(400);
    mocks.previewGroceryList.mockRejectedValueOnce(new errors.MissingList());
    expect((await POST(request(body), context)).status).toBe(404);
  });
});
