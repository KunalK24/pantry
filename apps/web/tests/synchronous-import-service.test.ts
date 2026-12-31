import { beforeEach, describe, expect, it, vi } from "vitest";

const { importRecipe, extractPantryItems, create, executeRaw, upsert } = vi.hoisted(() => ({
  upsert: vi.fn(),
  importRecipe: vi.fn(),
  extractPantryItems: vi.fn(),
  create: vi.fn(),
  executeRaw: vi.fn(),
}));
vi.mock("@/services/recipe-import-service", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/services/recipe-import-service")>(),
  importRecipe,
}));
vi.mock("@/services/pantry-extraction-service", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/services/pantry-extraction-service")>(),
  extractPantryItems,
}));
vi.mock("@/lib/prisma", () => ({ prisma: { aiJob: { create }, $executeRaw: executeRaw, aiUsage: { upsert } } }));

import { RecipeImportError } from "@/services/recipe-import-service";
import { extractPantrySynchronously, importRecipeSynchronously } from "@/services/synchronous-import-service";

const draft = {
  name: "Toast",
  instructions: ["Toast bread."],
  ingredients: [{ name: "Bread", quantity: "2" }],
};

beforeEach(() => vi.clearAllMocks());

describe("synchronous imports", () => {
  it("returns text recipe drafts without a database job", async () => {
    importRecipe.mockResolvedValue({ draft, imageCandidate: null });
    await expect(importRecipeSynchronously({ type: "text", text: "Toast" }, "user-1"))
      .resolves.toEqual({ draft, imageCandidate: null, importJobId: null });
    expect(create).not.toHaveBeenCalled();
  });

  it("returns an incomplete YouTube draft without creating an AiJob", async () => {
    const result = {
      status: "needs_input",
      draft: { ...draft, ingredients: [{ name: "Bread", quantity: "" }] },
      missingFields: ["ingredients.0.quantity"],
      imageCandidate: null,
    };
    importRecipe.mockResolvedValue(result);
    await expect(importRecipeSynchronously({ type: "url", url: "https://youtube.com/shorts/AbC123_-xyz" }, "user-1"))
      .resolves.toEqual({ ...result, importJobId: null });
    expect(create).not.toHaveBeenCalled();
  });

  it("stores nothing from a link import, and clears expired records", async () => {
    importRecipe.mockResolvedValue({ draft, imageCandidate: null });
    await expect(importRecipeSynchronously({ type: "url", url: "https://example.com" }, "user-1"))
      .resolves.toEqual({ draft, imageCandidate: null, importJobId: null });
    expect(create).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledOnce();
    expect(executeRaw.mock.calls[0][0].join("")).toContain('"expiresAt" < CURRENT_TIMESTAMP');
  });

  it("returns the import even when expired records cannot be cleared", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    executeRaw.mockRejectedValueOnce(new Error("offline"));
    importRecipe.mockResolvedValue({ draft, imageCandidate: null });
    await expect(importRecipeSynchronously({ type: "text", text: "Toast" }, "user-1")).resolves.toMatchObject({ draft });
  });

  it("returns pantry item drafts without storing the image", async () => {
    const input = { type: "image" as const, image: { mimeType: "image/jpeg" as const, data: "image" } };
    extractPantryItems.mockResolvedValue([{ name: "Carrots" }]);
    await expect(extractPantrySynchronously("user-1", input)).resolves.toEqual({ items: [{ name: "Carrots" }] });
    expect(create).not.toHaveBeenCalled();
  });

  it("aborts provider work when the request is canceled", async () => {
    const controller = new AbortController();
    importRecipe.mockImplementation((_input, options) => new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
    }));
    const importPromise = importRecipeSynchronously(
      { type: "text", text: "Toast" },
      "user-1",
      controller.signal,
    );
    controller.abort();
    await expect(importPromise).rejects.toThrow("Import timed out");
    expect(create).not.toHaveBeenCalled();
  });

  it("does not start provider work for an already canceled request", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(importRecipeSynchronously(
      { type: "text", text: "Toast" },
      "user-1",
      controller.signal,
    )).rejects.toThrow("Import timed out");
    expect(importRecipe).not.toHaveBeenCalled();
  });

  it("records what an import cost, and nothing for a free one", async () => {
    importRecipe.mockImplementation(async (_input, { meter }) => {
      meter.startGeminiCall({ textLength: 10 }).answered({
        usage: { total_input_tokens: 1000, total_output_tokens: 100, total_thought_tokens: 300 },
      });
      return { draft, imageCandidate: null };
    });
    await importRecipeSynchronously({ type: "url", url: "https://youtu.be/AbC123_-xyz" }, "user-1");
    expect(upsert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      create: expect.objectContaining({
        userId: "user-1", source: "recipe-youtube", imports: 1, costMicros: 4500, inputTokens: 1000, outputTokens: 400,
      }),
    }));

    upsert.mockClear();
    importRecipe.mockResolvedValue({ draft, imageCandidate: null });
    await importRecipeSynchronously({ type: "url", url: "https://example.com" }, "user-1");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("records an estimate when an import is canceled before the AI answers", async () => {
    const controller = new AbortController();
    importRecipe.mockImplementation((_input, { signal, meter }) => new Promise((_resolve, reject) => {
      meter.startGeminiCall({ imageCount: 1 });
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const importPromise = importRecipeSynchronously({ type: "text", text: "Toast" }, "user-1", controller.signal);
    controller.abort();
    await expect(importPromise).rejects.toThrow("Import timed out");
    expect(upsert.mock.calls[0][0].create.costMicros).toBeGreaterThan(0);
  });

  it("returns the result even when its cost cannot be recorded", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    upsert.mockRejectedValueOnce(new Error("offline"));
    importRecipe.mockImplementation(async (_input, { meter }) => {
      meter.startGeminiCall({ textLength: 10 });
      return { draft, imageCandidate: null };
    });
    await expect(importRecipeSynchronously({ type: "text", text: "Toast" }, "user-1")).resolves.toMatchObject({ draft });
  });

  it("logs why an import failed without the source", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    importRecipe.mockRejectedValue(new RecipeImportError("source_access_denied"));

    await expect(importRecipeSynchronously(
      { type: "url", url: "https://youtube.com/shorts/AbC123_-xyz" },
      "user-1",
    )).rejects.toThrow(RecipeImportError);

    expect(warn).toHaveBeenCalledWith("[import.failed]", expect.objectContaining({
      feature: "recipe", sourceType: "youtube", code: "source_access_denied",
    }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain("AbC123");
    warn.mockRestore();
  });
});
