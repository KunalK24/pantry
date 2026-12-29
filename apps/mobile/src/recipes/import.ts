import type { RecipeSummary } from "@pantry/shared/recipe";
import type { PreparedPhoto } from "@/images/photo";

export type RecipeImportDraft = {
  /** The page it came from. Added here, not by the server. */
  sourceUrl?: string | null;
  name: string;
  description?: string;
  mealType?: RecipeSummary["mealType"];
  timeMinutes?: number | null;
  servings?: number | null;
  ingredients: {
    name: string;
    quantity: string;
    unit?: string;
    brand?: string | null;
    modifiers?: string[];
    packageQuantity?: string | null;
    packageUnit?: string | null;
  }[];
  instructions: string[];
};

export type RecipeImportResponse = {
  draft: RecipeImportDraft;
  imageCandidate: { kind: "source_url"; url: string } | { kind: "source_upload" } | null;
  importJobId: string | null;
  status?: "needs_input";
  missingFields?: string[];
};

export type RecipeEditorDraft = {
  name: string;
  description: string;
  mealType: RecipeSummary["mealType"];
  time: string;
  servings: string;
  ingredients: { id: number; name: string; quantity: string; unit: string; originalName: string;
    brand: string | null; modifiers: string[]; packageQuantity: string | null; packageUnit: string | null }[];
  steps: { id: number; text: string }[];
};

export type RecipeImportWork = {
  mode: "text" | "url" | "photo";
  sourceText: string;
  sourceUrl: string;
  photo: PreparedPhoto | null;
  response: RecipeImportResponse | null;
  reviewing: boolean;
  edited: RecipeEditorDraft | null;
};

const importWork = new Map<string, RecipeImportWork>();
export function getRecipeImportWork(sessionKey: string) { return importWork.get(sessionKey) ?? null; }
export function setRecipeImportWork(sessionKey: string, work: RecipeImportWork) { importWork.set(sessionKey, work); }
export function clearRecipeImportWork(sessionKey?: string) {
  if (sessionKey) importWork.delete(sessionKey);
  else importWork.clear();
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isOptionalString = (value: unknown) => value === undefined || typeof value === "string";
const isOptionalNullableString = (value: unknown) => value === undefined || value === null || typeof value === "string";

export function isRecipeImportResponse(value: unknown): value is RecipeImportResponse {
  if (!isObject(value)) return false;
  if (!isObject(value.draft)) return false;
  const draft = value.draft;
  if (typeof draft.name !== "string" || !isOptionalString(draft.description) ||
    !(draft.mealType === undefined || draft.mealType === null ||
      ["breakfast", "lunch", "dinner", "snack", "dessert"].includes(String(draft.mealType))) ||
    !(draft.timeMinutes === undefined || draft.timeMinutes === null ||
      (typeof draft.timeMinutes === "number" && Number.isSafeInteger(draft.timeMinutes) && draft.timeMinutes > 0)) ||
    !(draft.servings === undefined || draft.servings === null ||
      (typeof draft.servings === "number" && Number.isSafeInteger(draft.servings) && draft.servings >= 1 && draft.servings <= 10_000)) ||
    !Array.isArray(draft.instructions) || !draft.instructions.every((step) => typeof step === "string") ||
    !Array.isArray(draft.ingredients) || !draft.ingredients.every((item: unknown) =>
      isObject(item) && typeof item.name === "string" && typeof item.quantity === "string" &&
      isOptionalString(item.unit) && isOptionalNullableString(item.brand) &&
      (item.modifiers === undefined || Array.isArray(item.modifiers) && item.modifiers.every((part) => typeof part === "string")) &&
      isOptionalNullableString(item.packageQuantity) && isOptionalNullableString(item.packageUnit))) return false;
  if (!(value.importJobId === null || typeof value.importJobId === "string")) return false;
  if (value.status !== undefined && value.status !== "needs_input") return false;
  if (value.status === "needs_input" &&
    (!Array.isArray(value.missingFields) || !value.missingFields.every((field: unknown) => typeof field === "string") ||
      value.importJobId !== null || value.imageCandidate !== null)) return false;
  return value.imageCandidate === null || isObject(value.imageCandidate) && (
    value.imageCandidate.kind === "source_upload" ||
    value.imageCandidate.kind === "source_url" && typeof value.imageCandidate.url === "string"
  );
}
