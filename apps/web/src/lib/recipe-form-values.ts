export type RecipeIngredientValue = {
  name: string;
  quantity: string;
  unit?: string | null;
  brand?: string | null;
  modifiers?: string[];
  packageQuantity?: string | null;
  packageUnit?: string | null;
};

export type RecipeFormValues = {
  name: string;
  description?: string | null;
  instructions: string[];
  mealType?: "breakfast" | "lunch" | "dinner" | "snack" | "dessert" | null;
  timeMinutes?: number | null;
  servings?: number | null;
  /** The page an imported recipe came from. Saved with a new recipe, and not editable. */
  sourceUrl?: string | null;
  ingredients: RecipeIngredientValue[];
};

export type IngredientRow = {
  id: number;
  originalName: string;
  originalStructuredFields: Array<"brand" | "modifiers" | "package">;
  editedStructuredFields: Array<"brand" | "modifiers" | "packageQuantity" | "packageUnit">;
  name: string;
  quantity: string;
  unit: string;
  brand: string;
  modifiers: string;
  packageQuantity: string;
  packageUnit: string;
};

export type InstructionRow = { id: number; text: string };

export const emptyIngredient = (id: number): IngredientRow => ({
  id,
  originalName: "",
  originalStructuredFields: [],
  editedStructuredFields: [],
  name: "",
  quantity: "",
  unit: "",
  brand: "",
  modifiers: "",
  packageQuantity: "",
  packageUnit: "",
});

export function initialIngredientRows(values?: RecipeFormValues) {
  if (!values?.ingredients.length) {
    return [emptyIngredient(0)];
  }

  return values.ingredients.map((ingredient, id) => ({
    id,
    originalName: ingredient.name,
    originalStructuredFields: [
      ...(ingredient.brand !== undefined ? ["brand" as const] : []),
      ...(ingredient.modifiers !== undefined ? ["modifiers" as const] : []),
      ...(ingredient.packageQuantity !== undefined || ingredient.packageUnit !== undefined ? ["package" as const] : []),
    ],
    editedStructuredFields: [],
    name: ingredient.name,
    quantity: ingredient.quantity ?? "",
    unit: ingredient.unit ?? "",
    brand: ingredient.brand ?? "",
    modifiers: ingredient.modifiers?.join(", ") ?? "",
    packageQuantity: ingredient.packageQuantity ?? "",
    packageUnit: ingredient.packageUnit ?? "",
  }));
}

export function initialInstructionRows(values?: RecipeFormValues): InstructionRow[] {
  return values?.instructions.length
    ? values.instructions.map((text, id) => ({ id, text }))
    : [{ id: 0, text: "" }];
}

type RecipeFields = {
  name: string;
  description: string;
  instructions: InstructionRow[];
  mealType: RecipeFormValues["mealType"] | "";
  timeMinutes: string;
  servings: string;
  ingredients: IngredientRow[];
  sourceUrl?: string | null;
};

function toIngredientBody(ingredient: IngredientRow) {
  const unit = ingredient.unit.trim();
  const brand = ingredient.brand.trim();
  const modifiers = ingredient.modifiers.split(",").map((value) => value.trim()).filter(Boolean);
  const packageQuantity = ingredient.packageQuantity.trim();
  const packageUnit = ingredient.packageUnit.trim();
  const nameChanged = ingredient.name.trim() !== ingredient.originalName.trim();
  const shouldSendBrand = (!nameChanged && ingredient.originalStructuredFields.includes("brand")) || ingredient.editedStructuredFields.includes("brand");
  const shouldSendModifiers = (!nameChanged && ingredient.originalStructuredFields.includes("modifiers")) || ingredient.editedStructuredFields.includes("modifiers");
  const shouldSendPackage = (!nameChanged && ingredient.originalStructuredFields.includes("package")) || ingredient.editedStructuredFields.includes("packageQuantity") || ingredient.editedStructuredFields.includes("packageUnit");

  return {
    name: ingredient.name.trim(),
    quantity: ingredient.quantity.trim(),
    ...(unit ? { unit } : {}),
    ...(shouldSendBrand ? { brand: brand || null } : {}),
    ...(shouldSendModifiers ? { modifiers } : {}),
    ...(shouldSendPackage ? { packageQuantity: packageQuantity || null, packageUnit: packageUnit || null } : {}),
  };
}

/** What the form sends to the server. */
export function toRecipeBody(fields: RecipeFields) {
  const description = fields.description.trim();
  return {
    name: fields.name.trim(),
    ...(description ? { description } : {}),
    // Steps are optional, so a blank one is left out.
    instructions: fields.instructions.map((step) => step.text.trim()).filter(Boolean),
    mealType: fields.mealType || null,
    timeMinutes: fields.timeMinutes === "" ? null : Number(fields.timeMinutes),
    servings: fields.servings === "" ? null : Number(fields.servings),
    ...(fields.sourceUrl ? { sourceUrl: fields.sourceUrl } : {}),
    ingredients: fields.ingredients.map(toIngredientBody),
  };
}

/** Whether saving `body` would send back exactly the recipe that was opened. */
export function isRecipeUnchanged(body: ReturnType<typeof toRecipeBody>, opened: RecipeFormValues) {
  return JSON.stringify(body) === JSON.stringify(toRecipeBody({
    name: opened.name,
    description: opened.description ?? "",
    instructions: initialInstructionRows(opened),
    mealType: opened.mealType ?? "",
    timeMinutes: opened.timeMinutes?.toString() ?? "",
    servings: opened.servings?.toString() ?? "",
    ingredients: initialIngredientRows(opened),
  }));
}
