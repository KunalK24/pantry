import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { geminiCreate, geminiClient, fetchHtml, htmlParse } = vi.hoisted(
  () => ({
    geminiCreate: vi.fn(),
    geminiClient: vi.fn(),
    fetchHtml: vi.fn(),
    htmlParse: vi.fn(),
  }),
);

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    interactions = { create: geminiCreate };
    constructor(options: unknown) {
      geminiClient(options);
    }
  },
}));
vi.mock("@/services/recipe-url-acquisition-service", () => ({
  fetchRecipeHtml: fetchHtml,
  validateUrl: (raw: string) => new URL(raw),
  RecipeUrlAcquisitionError: class extends Error {
    constructor(public code: string) {
      super(code);
    }
  },
}));
vi.mock("@/lib/recipe-parser", () => ({ parseRecipeHtml: htmlParse }));

import { createUsageMeter } from "@/lib/ai-usage";
import { importRecipe } from "@/services/recipe-import-service";
import { RecipeUrlAcquisitionError } from "@/services/recipe-url-acquisition-service";

const recipe = {
  name: "Toast",
  instructions: ["Toast bread."],
  ingredients: [{ name: "Bread", quantity: "2", unit: "slices" }],
};
const url = "https://example.com/recipe";

function firecrawlResponse(
  markdown: string,
  statusCode = 200,
  success = true,
): Response {
  return Response.json({
    success,
    data: { markdown, metadata: { statusCode } },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "gemini-test");
  vi.stubEnv("FIRECRAWL_API_KEY", "firecrawl-test");
  vi.stubEnv("YOUTUBE_API_KEY", "");
  vi.stubEnv("GEMINI_MODEL", "configured-model");
  fetchHtml.mockResolvedValue({ html: "<html>recipe</html>", finalUrl: url });
  htmlParse.mockResolvedValue(recipe);
  geminiCreate.mockResolvedValue({ output_text: JSON.stringify(recipe) });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        firecrawlResponse(
          "# Toast\n## Ingredients\n- 2 slices bread\n## Instructions\nToast bread.",
        ),
      ),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("recipe import service", () => {
  it("shows parsed ingredient details in a text import draft", async () => {
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({
      name: "Bean salad",
      instructions: ["Mix the ingredients."],
      ingredients: [{ name: "1 can (15 oz) Aldi garbanzo beans, drained", quantity: "1" }],
    }) });
    const result = await importRecipe({ type: "text", text: "Bean salad" });
    if (!("draft" in result)) {throw new Error("Expected a recipe draft");}
    expect(result.draft.ingredients[0]).toMatchObject({
      name: "1 can (15 oz) Aldi garbanzo beans, drained",
      brand: "Aldi",
      modifiers: ["drained"],
      packageQuantity: "15",
      packageUnit: "oz",
    });
  });

  it("sends a YouTube Short directly to Gemini without fetching its page", async () => {
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({ ...recipe, isRecipe: true }) });
    await expect(importRecipe({ type: "url", url: "https://youtube.com/shorts/AbC123_-xyz?si=tracking" }))
      .resolves.toEqual({ draft: recipe, imageCandidate: null });
    expect(fetchHtml).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(geminiCreate.mock.calls[0][0]).toMatchObject({
      input: [
        { type: "text" },
        { type: "video", uri: "https://www.youtube.com/watch?v=AbC123_-xyz" },
      ],
      store: false,
    });
  });

  describe("with video lengths checked", () => {
    const videoUrl = "https://www.youtube.com/watch?v=AbC123_-xyz";
    const lookup = (items: unknown[], status = 200) =>
      vi.mocked(fetch).mockResolvedValueOnce(Response.json({ items }, { status }));
    const video = (duration: string) => [{ contentDetails: { duration } }];
    beforeEach(() => vi.stubEnv("YOUTUBE_API_KEY", "youtube-test"));

    it.each(["PT20M", "PT57S"])("reads a video of %s", async (duration) => {
      lookup(video(duration));
      geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({ ...recipe, isRecipe: true }) });
      await expect(importRecipe({ type: "url", url: videoUrl })).resolves.toMatchObject({ draft: recipe });
      const [requested, init] = vi.mocked(fetch).mock.calls[0];
      expect(requested).toContain("id=AbC123_-xyz");
      expect(requested).not.toContain("youtube-test");
      expect(init?.headers).toEqual({ "x-goog-api-key": "youtube-test" });
    });

    it.each(["PT20M1S", "PT1H", "P1DT2S"])("refuses a video of %s before paying for it", async (duration) => {
      lookup(video(duration));
      await expect(importRecipe({ type: "url", url: videoUrl })).rejects.toMatchObject({ code: "video_too_long" });
      expect(geminiCreate).not.toHaveBeenCalled();
    });

    it("refuses missing videos, live streams and failed lookups", async () => {
      lookup([]);
      await expect(importRecipe({ type: "url", url: videoUrl })).rejects.toMatchObject({ code: "invalid_source" });
      lookup(video("P0D"));
      await expect(importRecipe({ type: "url", url: videoUrl })).rejects.toMatchObject({ code: "invalid_source" });
      lookup([], 403);
      await expect(importRecipe({ type: "url", url: videoUrl })).rejects.toMatchObject({ code: "provider_failure" });
      expect(geminiCreate).not.toHaveBeenCalled();
    });
  });

  it("counts a refused Gemini call as free, and a page read by Firecrawl as paid", async () => {
    const refused = createUsageMeter();
    geminiCreate.mockRejectedValueOnce(Object.assign(new Error("busy"), { status: 429 }));
    await expect(importRecipe({ type: "text", text: "Toast" }, { meter: refused })).rejects.toMatchObject({ code: "rate_limited" });
    expect(refused.total().costMicros).toBe(0);

    const read = createUsageMeter();
    htmlParse.mockRejectedValueOnce(new Error("incomplete"));
    geminiCreate.mockResolvedValueOnce({
      output_text: JSON.stringify(recipe),
      usage: { total_input_tokens: 1000, total_output_tokens: 100, total_thought_tokens: 0 },
    });
    await importRecipe({ type: "url", url }, { meter: read });
    expect(read.total()).toEqual({ costMicros: 1500 + 750 + 1267, inputTokens: 1000, outputTokens: 100 });
  });

  it("returns a finished draft when only an amount is missing, without inventing it", async () => {
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({
      isRecipe: true,
      name: "Toast",
      ingredients: [{ name: "Bread", quantity: "" }],
      instructions: ["Toast bread."],
    }) });
    await expect(importRecipe({ type: "url", url: "https://youtube.com/shorts/AbC123_-xyz" }))
      .resolves.toEqual({
        draft: { name: "Toast", ingredients: [{ name: "Bread", quantity: "" }], instructions: ["Toast bread."] },
        imageCandidate: null,
      });
  });

  it("ignores empty optional package fields in a video extraction", async () => {
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({
      isRecipe: true,
      name: "Toast",
      ingredients: [
        { name: "Bread", quantity: "2", packageQuantity: "", packageUnit: "" },
        { name: "Butter", quantity: "", packageQuantity: "", packageUnit: "g" },
      ],
      instructions: ["Toast bread."],
    }) });
    const result = await importRecipe({ type: "url", url: "https://youtube.com/shorts/AbC123_-xyz" });
    expect(result).not.toHaveProperty("missingFields");
    if (!("draft" in result)) {throw new Error("Expected a recipe draft");}
    expect(result.draft.ingredients).toEqual([
      { name: "Bread", quantity: "2" },
      { name: "Butter", quantity: "" },
    ]);
  });

  it("does not send malformed YouTube URLs through the generic page importer", async () => {
    await expect(importRecipe({ type: "url", url: "https://youtube.com/shorts/bad" }))
      .rejects.toMatchObject({ code: "invalid_source" });
    expect(fetchHtml).not.toHaveBeenCalled();
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("rejects a video without recipe evidence", async () => {
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({
      isRecipe: false,
      name: "",
      ingredients: [],
      instructions: [],
    }) });
    await expect(importRecipe({ type: "url", url: "https://youtube.com/shorts/AbC123_-xyz" }))
      .rejects.toMatchObject({ code: "invalid_source" });
  });

  it("uses a complete parsed page recipe directly without Gemini or Firecrawl", async () => {
    htmlParse.mockResolvedValue({
      ...recipe,
      ingredients: [{ name: "sourdough bread", quantity: "2", unit: "slices" }, { name: "Salt", quantity: "as needed" }],
    });
    await expect(importRecipe({ type: "url", url })).resolves.toEqual({
      draft: {
        ...recipe,
        ingredients: [{ name: "Sourdough Bread", quantity: "2", unit: "slices" }, { name: "Salt", quantity: "as needed" }],
      },
      imageCandidate: null,
    });
    expect(fetchHtml).toHaveBeenCalledWith(url, undefined);
    expect(htmlParse).toHaveBeenCalledWith(
      url,
      "<html>recipe</html>",
      undefined,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("reports direct import stages in order and awaits each callback", async () => {
    const stages: string[] = [];
    await importRecipe(
      { type: "url", url },
      {
        onProgress: async (stage) => {
          stages.push(stage);
        },
      },
    );
    expect(stages).toEqual(["acquiring_source", "normalizing", "validating"]);
  });

  it("uses the final redirected URL for HTML parsing", async () => {
    fetchHtml.mockResolvedValue({
      html: "<html>recipe</html>",
      finalUrl: "https://example.com/final",
    });
    await importRecipe({ type: "url", url });
    expect(htmlParse).toHaveBeenCalledWith(
      "https://example.com/final",
      "<html>recipe</html>",
      undefined,
    );
  });

  it("suggests the parsed page's structured recipe photo", async () => {
    const imageUrl = "https://example.com/finished-dish.jpg";
    fetchHtml.mockResolvedValue({
      html: `<img src="https://example.com/logo.png"><script type="application/ld+json">{"@type":"Recipe","image":["${imageUrl}"]}</script>`,
      finalUrl: url,
    });
    await expect(importRecipe({ type: "url", url })).resolves.toEqual({
      draft: recipe,
      imageCandidate: { kind: "source_url", url: imageUrl },
    });
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("returns only an image URL actually found on the page through the fallback", async () => {
    const imageUrl = "https://example.com/finished-dish.jpg";
    htmlParse.mockRejectedValue(new Error("incomplete"));
    vi.mocked(fetch).mockImplementation(async () =>
      firecrawlResponse("# Toast\n## Ingredients\n- 2 slices bread\n## Instructions\nToast bread."));
    fetchHtml.mockResolvedValue({
      html: `<script type="application/ld+json">{"@type":"Recipe","image":"${imageUrl}"}</script>`,
      finalUrl: url,
    });
    geminiCreate.mockResolvedValueOnce({
      output_text: JSON.stringify({ ...recipe, imageUrl }),
    });
    await expect(importRecipe({ type: "url", url })).resolves.toEqual({
      draft: recipe,
      imageCandidate: { kind: "source_url", url: imageUrl },
    });
    geminiCreate.mockResolvedValueOnce({
      output_text: JSON.stringify({ ...recipe, imageUrl: "https://example.com/invented.jpg" }),
    });
    await expect(importRecipe({ type: "url", url })).resolves.toEqual({
      draft: recipe,
      imageCandidate: null,
    });
  });

  it.each(["incomplete", "timeout", "invalid_input"])(
    "uses guarded markdown when HTML parsing is %s",
    async (reason) => {
      htmlParse.mockRejectedValue(new Error(reason));
      await expect(importRecipe({ type: "url", url })).resolves.toEqual({ draft: recipe, imageCandidate: null });
      expect(fetch).toHaveBeenCalledOnce();
      const [, request] = vi.mocked(fetch).mock.calls[0];
      expect(JSON.parse(request!.body as string)).toEqual({
        url,
        formats: ["markdown"],
        onlyMainContent: true,
        proxy: "basic",
      });
      expect(geminiCreate).toHaveBeenCalledOnce();
      expect(geminiCreate.mock.calls[0][0]).toMatchObject({
        model: "configured-model",
        store: false,
        input: expect.stringContaining("# Toast"),
      });
      expect(geminiCreate.mock.calls[0][0]).not.toHaveProperty("tools");
    },
  );

  it("falls back when the direct acquisition fails", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    await expect(importRecipe({ type: "url", url })).resolves.toEqual({ draft: recipe, imageCandidate: null });
    expect(htmlParse).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not send non-recipe direct HTML to Gemini before guarded fallback", async () => {
    htmlParse.mockResolvedValue(null);
    vi.mocked(fetch).mockResolvedValue(firecrawlResponse("# Travel guide\nVisit museums and parks."));
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({ code: "invalid_source" });
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("reports the acquisition and extraction stages through fallback", async () => {
    const stages: string[] = [];
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    await importRecipe(
      { type: "url", url },
      {
        onProgress: (stage) => {
          stages.push(stage);
        },
      },
    );
    expect(stages).toEqual([
      "acquiring_source",
      "acquiring_source",
      "normalizing",
      "validating",
    ]);
  });

  it("propagates progress persistence failures without starting a provider fallback", async () => {
    const progressError = new Error("progress write failed");
    await expect(
      importRecipe(
        { type: "url", url },
        {
          onProgress: (stage) => {
            if (stage === "normalizing") {
              throw progressError;
            }
          },
        },
      ),
    ).rejects.toBe(progressError);
    expect(htmlParse).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports missing Firecrawl configuration only when fallback is needed", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "not_configured",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects an unsafe URL without sending it to Firecrawl", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("unsafe_url"));
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "invalid_source",
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("requires both Firecrawl API success and a successful target-page status", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    vi.mocked(fetch).mockResolvedValueOnce(
      firecrawlResponse("# Toast", 200, false),
    );
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "provider_failure",
    });
    vi.mocked(fetch).mockResolvedValueOnce(firecrawlResponse("# Toast", 403));
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "source_access_denied",
    });
    vi.mocked(fetch).mockResolvedValueOnce(firecrawlResponse("# Toast", 404));
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "invalid_source",
    });
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("accepts a Firecrawl recipe page whose footer mentions reCAPTCHA", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    vi.mocked(fetch).mockResolvedValue(firecrawlResponse(
      "# Toast\n## Ingredients\n- 2 slices bread\n## Instructions\nToast bread.\n\nThis site is protected by reCAPTCHA. Sign in to comment.",
    ));
    await expect(importRecipe({ type: "url", url })).resolves.toEqual({ draft: recipe, imageCandidate: null });
  });

  it.each(["CAPTCHA required", "Checking your browser", "Access denied"])(
    "rejects a Firecrawl access page: %s",
    async (markdown) => {
      fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
      vi.mocked(fetch).mockResolvedValue(firecrawlResponse(markdown));
      await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
        code: "source_access_denied",
      });
      expect(geminiCreate).not.toHaveBeenCalled();
    },
  );

  it.each([
    "Sign in to view this recipe",
    "Accept cookies to continue",
    "Cookie consent required",
  ])("rejects a Firecrawl access or consent page: %s", async (markdown) => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    vi.mocked(fetch).mockResolvedValue(firecrawlResponse(markdown));
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "source_access_denied",
    });
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("rejects non-recipe markdown before Gemini", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    vi.mocked(fetch).mockResolvedValue(
      firecrawlResponse("# Travel guide\nVisit museums and parks."),
    );
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "invalid_source",
    });
    expect(geminiCreate).not.toHaveBeenCalled();
  });

  it("validates the Gemini fallback draft", async () => {
    fetchHtml.mockRejectedValue(new RecipeUrlAcquisitionError("access_denied"));
    geminiCreate.mockResolvedValue({
      output_text: JSON.stringify({ ...recipe, ingredients: [] }),
    });
    await expect(importRecipe({ type: "url", url })).rejects.toMatchObject({
      code: "invalid_extraction",
    });
    expect(geminiCreate).toHaveBeenCalledOnce();
  });

  it("keeps text and image on one Gemini request with no Firecrawl", async () => {
    await expect(
      importRecipe({ type: "text", text: "Toast bread" }),
    ).resolves.toEqual({ draft: recipe, imageCandidate: null });
    const imageData = Buffer.from("image").toString("base64");
    await expect(
      importRecipe({
        type: "image",
        image: { mimeType: "image/png", data: imageData },
      }),
    ).resolves.toEqual({ draft: recipe, imageCandidate: null });
    expect(geminiCreate).toHaveBeenCalledTimes(2);
    expect(geminiCreate.mock.calls[0][0].store).toBe(false);
    expect(geminiCreate.mock.calls[0][0].generation_config).toBeUndefined();
    expect(geminiCreate.mock.calls[1][0].generation_config).toEqual({ thinking_level: "low" });
    expect(geminiCreate.mock.calls[1][0].input[1]).toEqual({
      type: "image",
      mime_type: "image/png",
      data: imageData,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("suggests an uploaded image only when Gemini identifies a finished dish photo", async () => {
    const image = { mimeType: "image/png" as const, data: Buffer.from("image").toString("base64") };
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({ ...recipe, finishedDishPhoto: true }) });
    await expect(importRecipe({ type: "image", image })).resolves.toEqual({
      draft: recipe,
      imageCandidate: { kind: "source_upload" },
    });
    geminiCreate.mockResolvedValueOnce({ output_text: JSON.stringify({ ...recipe, finishedDishPhoto: false }) });
    await expect(importRecipe({ type: "image", image })).resolves.toEqual({
      draft: recipe,
      imageCandidate: null,
    });
  });

  it("reports text and image stages in order", async () => {
    const stages: string[] = [];
    const onProgress = (stage: string) => {
      stages.push(stage);
    };
    await importRecipe({ type: "text", text: "Toast bread" }, { onProgress });
    expect(stages).toEqual(["acquiring_source", "normalizing", "validating"]);
    stages.length = 0;
    await importRecipe(
      {
        type: "image",
        image: {
          mimeType: "image/png",
          data: Buffer.from("image").toString("base64"),
        },
      },
      { onProgress },
    );
    expect(stages).toEqual(["acquiring_source", "normalizing", "validating"]);
  });

  it("accepts a near-limit valid image without recursive base64 matching", async () => {
    const imageData = Buffer.alloc(3 * 1024 * 1024 - 1, 42).toString("base64");
    await expect(
      importRecipe({
        type: "image",
        image: { mimeType: "image/jpeg", data: imageData },
      }),
    ).resolves.toEqual({ draft: recipe, imageCandidate: null });
    expect(geminiCreate).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("preserves cancellation before provider fallback", async () => {
    const controller = new AbortController();
    fetchHtml.mockImplementation(async () => {
      controller.abort();
      throw new Error("aborted");
    });
    await expect(
      importRecipe({ type: "url", url }, { signal: controller.signal }),
    ).rejects.toMatchObject({ code: "timeout" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("enforces Gemini deadline when the SDK promise ignores abort", async () => {
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    geminiCreate.mockImplementation(() => {
      markStarted?.();
      return new Promise(() => undefined);
    });

    const importPromise = importRecipe({ type: "text", text: "Toast bread" });
    await started;
    expect(geminiCreate).toHaveBeenCalledOnce();
    deadline.abort(new DOMException("Gemini deadline reached", "TimeoutError"));

    await expect(importPromise).rejects.toMatchObject({ code: "timeout" });
  });
});
