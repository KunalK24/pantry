import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clientFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/client-cache", () => ({ clientFetch }));
vi.mock("@/lib/pantry-import-image", () => ({
  preparePantryImportImage: async (file: File) => file,
  readImageData: async () => "aW1hZ2U=",
}));

import { readPantryPhoto } from "@/lib/pantry-photo";

const photo = new File(["image"], "groceries.jpg", { type: "image/jpeg" });
const read = () => readPantryPhoto(photo, new AbortController().signal);

describe("reading a photo of groceries", () => {
  beforeEach(() => clientFetch.mockReset());
  afterEach(() => vi.restoreAllMocks());

  it("sends the photo and returns the items in it", async () => {
    clientFetch.mockResolvedValue(Response.json({ draft: { items: [{ name: "Limes", quantity: "4" }] } }));
    expect(await read()).toEqual([expect.objectContaining({ name: "Limes", quantity: "4" })]);
    expect(clientFetch.mock.calls[0][0]).toBe("/api/pantry-extractions");
    expect(JSON.parse(clientFetch.mock.calls[0][1].body)).toEqual({ type: "image", image: { mimeType: "image/jpeg", data: "aW1hZ2U=" } });
  });

  it("passes on the server's reason for refusing", async () => {
    clientFetch.mockResolvedValue(Response.json({ error: "Daily import limit reached. Please try again later." }, { status: 429 }));
    await expect(read()).rejects.toThrow("Daily import limit reached");
  });

  it("explains lost connections and unusable answers", async () => {
    clientFetch.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(read()).rejects.toThrow("Unable to reach the server");
    clientFetch.mockResolvedValueOnce(Response.json({ draft: null }));
    await expect(read()).rejects.toThrow("Unable to read this photo");
  });
});
