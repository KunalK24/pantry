import { describe, expect, it } from "vitest";

import { restorableDraft, type SavedImport } from "./ImportRecipeDialog";

const edited: SavedImport = {
  step: "review",
  importMode: "text",
  sourceText: "Original recipe text",
  sourceUrl: "",
  hadSourceImage: false,
  draft: {
    name: "Imported name",
    servings: 4,
    instructions: ["Imported step"],
    ingredients: [{ name: "Rice", quantity: "1", unit: "cup" }],
  },
  formDraft: {
    name: "My edited name",
    description: "My notes",
    mealType: "dinner",
    timeMinutes: "35",
    servings: "6",
    instructions: [{ id: 2, text: "My edited step" }],
    ingredients: [{
      id: 4, originalName: "Rice", originalStructuredFields: [], editedStructuredFields: [],
      name: "Brown rice", quantity: "2", unit: "cups", brand: "", modifiers: "",
      packageQuantity: "", packageUnit: "",
    }],
    imageChoice: "keep",
    imageFile: null,
  },
  draftJobId: null,
  draftKey: "draft-1",
  missingFields: [],
  imageCandidate: null,
};

describe("recipe import draft recovery", () => {
  it("retains the source and every manually edited form field through storage serialization", () => {
    const restored = JSON.parse(JSON.stringify(restorableDraft(edited))) as SavedImport;
    expect(restored.step).toBe("review");
    expect(restored.sourceText).toBe("Original recipe text");
    expect(restored.formDraft).toMatchObject({
      name: "My edited name",
      description: "My notes",
      mealType: "dinner",
      timeMinutes: "35",
      servings: "6",
      instructions: [{ id: 2, text: "My edited step" }],
      ingredients: [{ id: 4, name: "Brown rice", quantity: "2", unit: "cups" }],
    });
  });

  it("drops file-only image choices after a reload while retaining the text draft", () => {
    const stored = restorableDraft({
      ...edited,
      hadSourceImage: true,
      imageCandidate: { kind: "source_upload", file: {} as File },
      formDraft: { ...edited.formDraft!, imageChoice: "suggested" },
      sourceImage: {} as File,
    });
    expect(stored).not.toHaveProperty("sourceImage");
    expect(stored.imageCandidate).toBeNull();
    expect(stored.formDraft?.imageChoice).toBe("omit");
    expect(stored.formDraft?.name).toBe("My edited name");
  });
});
