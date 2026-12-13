import { beforeEach, describe, expect, it, vi } from "vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    interactions = { create };
  },
}));

import { extractPantryItems } from "@/services/pantry-extraction-service";

const image = {
  type: "image" as const,
  image: {
    mimeType: "image/jpeg" as const,
    data: Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString("base64"),
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "gemini-test");
});

describe("pantry photo ingredient details", () => {
  it("uses the shared parser to return visible brand and package details", async () => {
    create.mockResolvedValue({ output_text: JSON.stringify({
      items: [{ name: "1 can (15 oz) Aldi garbanzo beans", quantity: "1" }],
    }) });
    await expect(extractPantryItems(image)).resolves.toEqual([{
      name: "1 can (15 oz) Aldi garbanzo beans",
      quantity: "1",
      unit: "can",
      brand: "Aldi",
      packageQuantity: "15",
      packageUnit: "oz",
    }]);
  });

  it("leaves an unknown package size unset", async () => {
    create.mockResolvedValue({ output_text: JSON.stringify({
      items: [{ name: "Black beans", quantity: "2", unit: "cans" }],
    }) });
    await expect(extractPantryItems(image)).resolves.toEqual([{
      name: "Black beans",
      quantity: "2",
      unit: "cans",
    }]);
  });
});
