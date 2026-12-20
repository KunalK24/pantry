import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { MAX_RECIPE_SOURCE_BYTES } from "@/lib/recipe-import-image";
import { preparePantryImportImage } from "./pantry-import-image";

afterEach(() => vi.unstubAllGlobals());

describe("pantry image preparation", () => {
  it("accepts a source larger than the request limit after resizing", async () => {
    const source = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "groceries.png", { type: "image/png" });
    const close = vi.fn();
    const toBlob = vi.fn((done: (blob: Blob) => void) => done(new Blob([new Uint8Array(100)])));
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 3200, height: 2400, close }));
    vi.stubGlobal("document", { createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() }),
      toBlob,
    }) });

    const prepared = await preparePantryImportImage(source);

    expect(prepared.name).toBe("groceries.jpg");
    expect(prepared.type).toBe("image/jpeg");
    expect(prepared.size).toBeLessThan(MAX_IMAGE_BYTES);
    expect(close).toHaveBeenCalledOnce();
  });

  it("rejects sources above 20 MiB and unsupported formats", async () => {
    const tooLarge = new File([new Uint8Array(MAX_RECIPE_SOURCE_BYTES + 1)], "groceries.png", { type: "image/png" });
    const unsupported = new File([new Uint8Array(10)], "groceries.gif", { type: "image/gif" });
    await expect(preparePantryImportImage(tooLarge)).rejects.toThrow("no larger than 20 MiB");
    await expect(preparePantryImportImage(unsupported)).rejects.toThrow("JPEG, PNG, or WebP");
  });

  it("explains image decoding failures", async () => {
    const source = new File([new Uint8Array(MAX_IMAGE_BYTES + 1)], "broken.png", { type: "image/png" });
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("decode failed")));
    await expect(preparePantryImportImage(source)).rejects.toThrow("Unable to open that image");
  });
});
