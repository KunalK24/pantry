import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  setChecked: vi.fn(),
}));
const errors = vi.hoisted(() => ({
  MissingList: class NamedGroceryListNotFoundError extends Error {},
  MissingItem: class NamedGroceryListItemNotFoundError extends Error {},
  Conflict: class NamedGroceryListRevisionConflictError extends Error {},
}));

vi.mock("@/lib/auth", () => ({ requireAuth: mocks.requireAuth }));
vi.mock("@/services/named-grocery-list-service", () => ({
  setGroceryItemChecked: mocks.setChecked,
  NamedGroceryListNotFoundError: errors.MissingList,
  NamedGroceryListItemNotFoundError: errors.MissingItem,
  NamedGroceryListRevisionConflictError: errors.Conflict,
}));

import { PATCH } from "@/app/api/grocery-lists/[id]/items/[lineKey]/route";

const id = "cm42345678901234567890123";
const lineKey = "ingredient:rice";
const context = { params: Promise.resolve({ id, lineKey }) };
const request = (body: unknown) => new Request("http://localhost/api/grocery-lists/item", {
  method: "PATCH", body: JSON.stringify(body),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAuth.mockResolvedValue({ user: { id: "user-1" }, response: null });
});

describe("PATCH grocery item checked", () => {
  it("updates only checked state with an expected revision", async () => {
    mocks.setChecked.mockResolvedValue({ lineKey, checked: true, revision: 4 });
    const response = await PATCH(request({ checked: true, expectedRevision: 3 }), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ lineKey, checked: true, revision: 4 });
    expect(mocks.setChecked).toHaveBeenCalledWith("user-1", id, lineKey, {
      checked: true, expectedRevision: 3,
    });
  });

  it("rejects invalid input before reaching the service", async () => {
    const response = await PATCH(request({ checked: "yes", expectedRevision: -1 }), context);
    expect(response.status).toBe(400);
    expect(mocks.setChecked).not.toHaveBeenCalled();
  });

  it("requires authentication", async () => {
    mocks.requireAuth.mockResolvedValue({ response: Response.json({ error: "Unauthorized" }, { status: 401 }) });
    const response = await PATCH(request({ checked: true, expectedRevision: 0 }), context);
    expect(response.status).toBe(401);
    expect(mocks.setChecked).not.toHaveBeenCalled();
  });

  it("distinguishes a missing item from a stale revision", async () => {
    mocks.setChecked.mockRejectedValueOnce(new errors.MissingItem());
    const missing = await PATCH(request({ checked: true, expectedRevision: 0 }), context);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ code: "ITEM_NOT_FOUND" });

    mocks.setChecked.mockRejectedValueOnce(new errors.Conflict());
    const stale = await PATCH(request({ checked: true, expectedRevision: 0 }), context);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ code: "REVISION_CONFLICT" });
  });
});
