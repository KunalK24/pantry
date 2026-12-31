import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, getImage, getVersion, saveImage, deleteImage } = vi.hoisted(() => ({
  auth: vi.fn(),
  getImage: vi.fn(),
  getVersion: vi.fn(),
  saveImage: vi.fn(),
  deleteImage: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireAuth: auth }));
vi.mock("@/services/recipe-service", () => ({
  RecipeNotFoundError: class RecipeNotFoundError extends Error {
    constructor(recipeId: string) { super(`Recipe ${recipeId} was not found`); }
  },
}));
vi.mock("@/services/recipe-image-service", () => ({
  getRecipeImage: getImage,
  getRecipeImageVersion: getVersion,
  saveRecipeImage: saveImage,
  deleteRecipeImage: deleteImage,
  RecipeImageError: class RecipeImageError extends Error {
    constructor(public code: string) { super(code); }
  },
}));

import { GET, POST, DELETE } from "@/app/api/recipes/[id]/image/route";
import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { RecipeNotFoundError } from "@/services/recipe-service";

const recipeId = "cm12345678901234567890123";
const userId = "cm22345678901234567890123";
const endpoint = `http://localhost/api/recipes/${recipeId}/image`;
const context = { params: Promise.resolve({ id: recipeId }) };

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: userId }, response: null });
  getVersion.mockResolvedValue("v2");
});

describe("recipe image route", () => {
  it("requires authentication before reading the image", async () => {
    auth.mockResolvedValue({ user: null, response: Response.json({ error: "Unauthorized" }, { status: 401 }) });
    expect((await GET(new Request(endpoint), context)).status).toBe(401);
    expect(getImage).not.toHaveBeenCalled();
  });

  it("serves an owned image with private cache headers and reports absent images", async () => {
    getImage.mockResolvedValueOnce({ mimeType: "image/jpeg", data: Uint8Array.from([0xff, 0xd8, 0xff]), version: "v2" });
    const response = await GET(new Request(endpoint), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(response.headers.get("ETag")).toBe('"v2"');
    expect(getImage).toHaveBeenCalledWith(userId, recipeId, "full");
    getVersion.mockResolvedValue(null);
    expect((await GET(new Request(endpoint), context)).status).toBe(404);
  });

  it("lets a photo be cached for good only at its current version", async () => {
    getImage.mockResolvedValue({ mimeType: "image/jpeg", data: Uint8Array.from([0xff]), version: "v2" });
    const current = await GET(new Request(`${endpoint}?v=v2`), context);
    expect(current.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    const old = await GET(new Request(`${endpoint}?v=v1`), context);
    expect(old.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  it("serves the small copy under its own tag, and rejects unknown sizes", async () => {
    getImage.mockResolvedValue({ mimeType: "image/webp", data: Uint8Array.from([0x52]), version: "v2" });
    const thumb = await GET(new Request(`${endpoint}?size=thumb&v=v2`), context);
    expect(thumb.status).toBe(200);
    expect(getImage).toHaveBeenCalledWith(userId, recipeId, "thumb");
    expect(thumb.headers.get("ETag")).toBe('"v2-thumb"');
    expect(thumb.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    // The full photo's tag must not answer for the small copy, or a cache would mix them up.
    const mixed = await GET(new Request(`${endpoint}?size=thumb`, { headers: { "If-None-Match": '"v2"' } }), context);
    expect(mixed.status).toBe(200);
    const unchanged = await GET(new Request(`${endpoint}?size=thumb`, { headers: { "If-None-Match": '"v2-thumb"' } }), context);
    expect(unchanged.status).toBe(304);
    expect((await GET(new Request(`${endpoint}?size=huge`), context)).status).toBe(400);
  });

  it("confirms an unchanged photo without reading it", async () => {
    const response = await GET(new Request(endpoint, { headers: { "If-None-Match": 'W/"v2"' } }), context);
    expect(response.status).toBe(304);
    expect(getImage).not.toHaveBeenCalled();
  });

  it("serves images saved under the previous 5 MiB limit", async () => {
    getImage.mockResolvedValue({ mimeType: "image/jpeg", data: new Uint8Array(MAX_IMAGE_BYTES + 1), version: "v2" });
    const response = await GET(new Request(endpoint), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Length")).toBe(String(MAX_IMAGE_BYTES + 1));
  });

  it("rejects a stored image above the previous response limit", async () => {
    getImage.mockResolvedValue({ mimeType: "image/jpeg", data: new Uint8Array(5 * 1024 * 1024 + 1), version: "v2" });
    expect((await GET(new Request(endpoint), context)).status).toBe(413);
  });

  it("returns 404 for an unowned recipe on GET, POST, and DELETE", async () => {
    const missing = new RecipeNotFoundError(recipeId);
    getVersion.mockRejectedValue(missing);
    saveImage.mockRejectedValue(missing);
    deleteImage.mockRejectedValue(missing);
    expect((await GET(new Request(endpoint), context)).status).toBe(404);
    const form = new FormData();
    form.set("file", new File([Uint8Array.from([0xff, 0xd8, 0xff, 0x00])], "dish.jpg", { type: "image/jpeg" }));
    expect((await POST(new Request(endpoint, { method: "POST", body: form }), context)).status).toBe(404);
    expect((await DELETE(new Request(endpoint, { method: "DELETE" }), context)).status).toBe(404);
  });

  it("accepts one image file and passes the authenticated user to storage", async () => {
    const saved = { imageUrl: `/api/recipes/${recipeId}/image`, imageVersion: "v3" };
    saveImage.mockResolvedValue(saved);
    const form = new FormData();
    form.set("file", new File([Uint8Array.from([0xff, 0xd8, 0xff, 0x00])], "dish.jpg", { type: "image/jpeg" }));
    const response = await POST(new Request(endpoint, { method: "POST", body: form }), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(saved);
    expect(saveImage).toHaveBeenCalledWith(userId, recipeId, expect.any(Buffer), "image/jpeg");
  });

  it("accepts only an uploaded file", async () => {
    const response = await POST(new Request(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ importJobId: recipeId }) }), context);
    expect(response.status).toBe(415);
    expect(saveImage).not.toHaveBeenCalled();
  });

  it("rejects oversized upload bodies before saving", async () => {
    const oversized = await POST(new Request(endpoint, { method: "POST", headers: { "Content-Type": "multipart/form-data; boundary=test" }, body: new Uint8Array(MAX_IMAGE_BYTES + 64 * 1024 + 1) }), context);
    expect(oversized.status).toBe(413);
    expect(saveImage).not.toHaveBeenCalled();
  });
});
