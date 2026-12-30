import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { prepareCoverPhoto, prepareRecipeImage } from "./recipe-import-image";

afterEach(() => vi.unstubAllGlobals());

describe("recipe image preparation", () => {
  it("keeps images within the request limit intact", async () => {
    const image = new File([new Uint8Array(100)], "recipe.png", { type: "image/png" });
    expect(await prepareRecipeImage(image)).toBe(image);
  });

  it("resizes a large photo until it fits the import request", async () => {
    const image = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "recipe.png", { type: "image/png" });
    const close = vi.fn();
    const fillRect = vi.fn();
    const drawImage = vi.fn();
    const toBlob = vi.fn()
      .mockImplementationOnce((done: (blob: Blob) => void) => done(new Blob([new Uint8Array(MAX_IMAGE_BYTES + 1)])))
      .mockImplementationOnce((done: (blob: Blob) => void) => done(new Blob([new Uint8Array(100)], { type: "image/jpeg" })));
    const canvas = { width: 0, height: 0, getContext: () => ({ fillStyle: "", fillRect, drawImage }), toBlob };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 4000, height: 3000, close }));
    vi.stubGlobal("document", { createElement: () => canvas });

    const prepared = await prepareRecipeImage(image);

    expect(prepared.name).toBe("recipe.jpg");
    expect(prepared.type).toBe("image/jpeg");
    expect(prepared.size).toBe(100);
    expect(toBlob).toHaveBeenCalledTimes(2);
    expect(canvas.width).toBe(2600);
    expect(canvas.height).toBe(1950);
    expect(fillRect).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledOnce();
  });

  function stubBrowser(outputBytes: number) {
    const canvas = {
      width: 0, height: 0, getContext: () => ({ fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() }),
      toBlob: (done: (blob: Blob) => void) => done(new Blob([new Uint8Array(outputBytes)], { type: "image/jpeg" })),
    };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 4000, height: 3000, close: vi.fn() }));
    vi.stubGlobal("document", { createElement: () => canvas });
    return canvas;
  }

  it("shrinks a cover photo that would be slow to upload", async () => {
    const canvas = stubBrowser(300_000);
    const prepared = await prepareCoverPhoto(new File([new Uint8Array(2_000_000)], "dish.png", { type: "image/png" }));
    expect([prepared.name, prepared.size, canvas.width, canvas.height]).toEqual(["dish.jpg", 300_000, 1600, 1200]);
  });

  it("keeps a cover photo that is small, or that shrinking would make bigger", async () => {
    const small = new File([new Uint8Array(100)], "small.png", { type: "image/png" });
    expect(await prepareCoverPhoto(small)).toBe(small);
    stubBrowser(900_000);
    const dense = new File([new Uint8Array(500_000)], "dense.webp", { type: "image/webp" });
    expect(await prepareCoverPhoto(dense)).toBe(dense);
  });
});
