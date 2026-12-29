"use client";

import { clientFetch } from "@/lib/client-cache";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type SubmitEvent } from "react";
import { MAX_IMAGE_BYTES } from "@/lib/image-upload";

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

export type RecipeImageCandidate =
  | { kind: "source_url"; url: string; importJobId: string }
  | { kind: "source_upload"; file: File };

type RecipeFormProps = (
  | {
      mode?: "create";
      initialValues?: RecipeFormValues;
      recipeId?: never;
    }
  | { mode: "edit"; initialValues: RecipeFormValues; recipeId: string }
) & {
  initialImageUrl?: string | null;
  imageCandidate?: RecipeImageCandidate | null;
  onSubmittingChange?: (isSubmitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
  draftState?: RecipeFormDraft | null;
  onDraftChange?: (draft: RecipeFormDraft) => void;
};

type IngredientRow = {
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

type InstructionRow = { id: number; text: string };

type SubmissionStatus =
  | { type: "success"; message: string }
  | { type: "error"; message: string }
  | null;

const MAX_INGREDIENTS = 100;
const MAX_INSTRUCTIONS = 100;
const MAX_TIME_MINUTES = 2_147_483_647;
const supportedImageTypes = ["image/jpeg", "image/png", "image/webp"];
type ImageChoice = "keep" | "omit" | "upload" | "suggested";

export type RecipeFormDraft = {
  name: string;
  description: string;
  instructions: InstructionRow[];
  mealType: RecipeFormValues["mealType"] | "";
  timeMinutes: string;
  servings: string;
  ingredients: IngredientRow[];
  imageChoice: ImageChoice;
  imageFile: File | null;
};

const emptyIngredient = (id: number): IngredientRow => ({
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

function initialIngredientRows(values?: RecipeFormValues) {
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

function initialInstructionRows(values?: RecipeFormValues): InstructionRow[] {
  return values?.instructions.length
    ? values.instructions.map((text, id) => ({ id, text }))
    : [{ id: 0, text: "" }];
}

function responseErrorMessage(payload: unknown) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  return "Unable to save the recipe. Please try again.";
}

export default function RecipeForm(props: RecipeFormProps) {
  const mode = props.mode ?? "create";
  const initialValues = props.initialValues;
  const initialRows = props.draftState?.ingredients ?? initialIngredientRows(initialValues);
  const nextIngredientId = useRef(Math.max(0, ...initialRows.map((row) => row.id)) + 1);
  const initialSteps = props.draftState?.instructions ?? initialInstructionRows(initialValues);
  const nextInstructionId = useRef(Math.max(0, ...initialSteps.map((row) => row.id)) + 1);
  const submittingRef = useRef(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(props.draftState?.name ?? initialValues?.name ?? "");
  const [description, setDescription] = useState(
    props.draftState?.description ?? initialValues?.description ?? "",
  );
  const [instructions, setInstructions] = useState<InstructionRow[]>(initialSteps);
  const [mealType, setMealType] = useState(props.draftState?.mealType ?? initialValues?.mealType ?? "");
  const [timeMinutes, setTimeMinutes] = useState(
    props.draftState?.timeMinutes ?? initialValues?.timeMinutes?.toString() ?? "",
  );
  const [servings, setServings] = useState(
    props.draftState?.servings ?? initialValues?.servings?.toString() ?? "",
  );
  const [ingredients, setIngredients] = useState<IngredientRow[]>(initialRows);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<SubmissionStatus>(null);
  const [imageChoice, setImageChoice] = useState<ImageChoice>(props.draftState?.imageChoice ?? (props.imageCandidate ? "omit" : "keep"));
  const [imageFile, setImageFile] = useState<File | null>(props.draftState?.imageFile ?? null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [candidateImagePreview, setCandidateImagePreview] = useState<string | null>(null);
  const [savedRecipeId, setSavedRecipeId] = useState<string | null>(null);
  const [pendingImageSave, setPendingImageSave] = useState(false);
  const router = useRouter();
  const onDraftChange = props.onDraftChange;
  useEffect(() => {
    onDraftChange?.({ name, description, instructions, mealType, timeMinutes, servings, ingredients, imageChoice, imageFile });
  }, [onDraftChange, name, description, instructions, mealType, timeMinutes, servings, ingredients, imageChoice, imageFile]);

  useEffect(() => {
    const previewFile = imageChoice === "upload" ? imageFile : null;
    if (!previewFile) {
      return;
    }
    const url = URL.createObjectURL(previewFile);
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setImagePreview(url);
      }
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [imageChoice, imageFile]);

  useEffect(() => {
    const file = props.imageCandidate?.kind === "source_upload" ? props.imageCandidate.file : null;
    if (!file) {
      return;
    }
    const url = URL.createObjectURL(file);
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setCandidateImagePreview(url);
      }
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [props.imageCandidate]);

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      return;
    }
    if (!supportedImageTypes.includes(file.type) || file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      setStatus({ type: "error", message: "Choose a nonempty JPEG, PNG, or WebP image up to 3 MiB." });
      event.target.value = "";
      return;
    }
    setImageFile(file);
    setImageChoice("upload");
    setStatus(null);
  }

  async function saveImage(recipeId: string) {
    const endpoint = `/api/recipes/${recipeId}/image`;
    if (imageChoice === "keep" || (imageChoice === "omit" && !props.initialImageUrl)) {
      return;
    }
    if (imageChoice === "omit") {
      const response = await clientFetch(endpoint, { method: "DELETE" });
      if (!response.ok) {
        throw new Error(responseErrorMessage(await response.json().catch(() => null)));
      }
      return;
    }
    const candidate = props.imageCandidate;
    if (imageChoice === "suggested" && candidate?.kind === "source_url") {
      const response = await clientFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ importJobId: candidate.importJobId }),
      });
      if (!response.ok) {
        throw new Error(responseErrorMessage(await response.json().catch(() => null)));
      }
      return;
    }
    const file = imageChoice === "upload" ? imageFile : candidate?.kind === "source_upload" ? candidate.file : null;
    if (!file) {
      throw new Error("Choose a cover image before saving.");
    }
    const body = new FormData();
    body.set("file", file);
    const response = await clientFetch(endpoint, { method: "POST", body });
    if (!response.ok) {
      throw new Error(responseErrorMessage(await response.json().catch(() => null)));
    }
  }

  async function retryImageSave() {
    if (submittingRef.current || !pendingImageSave) {
      return;
    }
    const recipeId = mode === "edit" ? props.recipeId : savedRecipeId;
    if (!recipeId) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    props.onSubmittingChange?.(true);
    setStatus(null);
    try {
      await saveImage(recipeId);
      setPendingImageSave(false);
      setSavedRecipeId(null);
      if (mode === "create") {
        setName("");
        setDescription("");
        setServings("");
        setInstructions([{ id: nextInstructionId.current++, text: "" }]);
        setIngredients([emptyIngredient(nextIngredientId.current++)]);
        setImageFile(null);
        if (imageInputRef.current) {
          imageInputRef.current.value = "";
        }
        setImageChoice("keep");
      }
      setStatus({ type: "success", message: "Recipe image saved successfully." });
      props.onSuccess?.();
      if (mode === "edit") {
        router.replace("/recipes");
      }
    } catch (error) {
      setStatus({
        type: "error",
        message: `Recipe saved, but the cover image could not be saved: ${error instanceof Error ? error.message : "Please try again."}`,
      });
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      props.onSubmittingChange?.(false);
    }
  }

  function addIngredient() {
    if (ingredients.length >= MAX_INGREDIENTS) {
      return;
    }

    setStatus(null);
    setIngredients((current) => [
      ...current,
      emptyIngredient(nextIngredientId.current++),
    ]);
  }

  function updateIngredient(
    id: number,
    field: "name" | "quantity" | "unit" | "brand" | "modifiers" | "packageQuantity" | "packageUnit",
    value: string,
  ) {
    setStatus(null);
    setIngredients((current) =>
      current.map((ingredient) =>
        ingredient.id === id
          ? {
              ...ingredient,
              [field]: value,
              editedStructuredFields:
                field === "brand" || field === "modifiers" || field === "packageQuantity" || field === "packageUnit"
                  ? [...new Set([...ingredient.editedStructuredFields, field])]
                  : ingredient.editedStructuredFields,
            }
          : ingredient,
      ),
    );
  }

  function removeIngredient(id: number) {
    setStatus(null);
    setIngredients((current) =>
      current.length === 1
        ? current
        : current.filter((ingredient) => ingredient.id !== id),
    );
  }

  function addInstruction() {
    if (instructions.length >= MAX_INSTRUCTIONS) {
      return;
    }
    setStatus(null);
    setInstructions((current) => [...current, { id: nextInstructionId.current++, text: "" }]);
  }

  function updateInstruction(id: number, text: string) {
    setStatus(null);
    setInstructions((current) => current.map((step) => step.id === id ? { ...step, text } : step));
  }

  function removeInstruction(id: number) {
    setStatus(null);
    setInstructions((current) => current.length === 1 ? current : current.filter((step) => step.id !== id));
  }

  function moveInstruction(index: number, direction: -1 | 1) {
    setStatus(null);
    setInstructions((current) => {
      const destination = index + direction;
      if (destination < 0 || destination >= current.length) {
        return current;
      }
      const reordered = [...current];
      [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
      return reordered;
    });
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submittingRef.current) {
      return;
    }

    if (pendingImageSave) {
      await retryImageSave();
      return;
    }

    setStatus(null);

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    const trimmedInstructions = instructions.map((step) => step.text.trim());
    const parsedTimeMinutes = timeMinutes === "" ? null : Number(timeMinutes);
    const parsedServings = servings === "" ? null : Number(servings);
    const normalizedIngredients = ingredients.map((ingredient) => {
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
    });

    if (
      !trimmedName ||
      trimmedInstructions.some((step) => !step) ||
      normalizedIngredients.some(
        (ingredient) => !ingredient.name || !ingredient.quantity,
      )
    ) {
      setStatus({
        type: "error",
        message: "Complete all required fields before saving the recipe.",
      });
      return;
    }

    if (ingredients.some((ingredient) => {
      const packageQuantity = ingredient.packageQuantity.trim();
      const packageUnit = ingredient.packageUnit.trim();
      return Boolean(packageQuantity) !== Boolean(packageUnit) ||
        (packageQuantity !== "" && (!Number.isFinite(Number(packageQuantity)) || Number(packageQuantity) <= 0));
    })) {
      setStatus({ type: "error", message: "Enter a positive package size and its unit together." });
      return;
    }

    if (normalizedIngredients.length > MAX_INGREDIENTS) {
      setStatus({
        type: "error",
        message: "A recipe can have at most 100 ingredients.",
      });
      return;
    }

    if (trimmedInstructions.length > MAX_INSTRUCTIONS) {
      setStatus({ type: "error", message: "A recipe can have at most 100 steps." });
      return;
    }

    if (parsedTimeMinutes !== null && (!Number.isSafeInteger(parsedTimeMinutes) || parsedTimeMinutes < 1 || parsedTimeMinutes > MAX_TIME_MINUTES)) {
      setStatus({ type: "error", message: `Total time must be a whole number of minutes between 1 and ${MAX_TIME_MINUTES.toLocaleString()}.` });
      return;
    }

    if (parsedServings !== null && (!Number.isSafeInteger(parsedServings) || parsedServings < 1 || parsedServings > 10_000)) {
      setStatus({ type: "error", message: "Servings must be a whole number between 1 and 10,000." });
      return;
    }

    if (
      trimmedName.length > 200 ||
      trimmedDescription.length > 2000 ||
      trimmedInstructions.reduce((total, step) => total + step.length, 0) > 20000 ||
      normalizedIngredients.some(
        (ingredient) =>
          ingredient.name.length > 200 ||
          ingredient.quantity.length > 100 ||
          (ingredient.unit?.length ?? 0) > 100 ||
          (ingredient.brand?.length ?? 0) > 100 ||
          (ingredient.packageQuantity?.length ?? 0) > 20 ||
          (ingredient.modifiers?.length ?? 0) > 10 ||
          ingredient.modifiers?.some((modifier) => modifier.length > 100),
      )
    ) {
      setStatus({
        type: "error",
        message: "Some recipe fields are too long. Shorten them before saving.",
      });
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    props.onSubmittingChange?.(true);

    const recipe = {
      name: trimmedName,
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
      instructions: trimmedInstructions,
      mealType: mealType || null,
      timeMinutes: parsedTimeMinutes,
      servings: parsedServings,
      ...(mode === "create" && props.initialValues?.sourceUrl ? { sourceUrl: props.initialValues.sourceUrl } : {}),
      ingredients: normalizedIngredients,
    };
    let wasSuccessful = false;

    try {
      const endpoint =
        mode === "edit" || savedRecipeId ? `/api/recipes/${mode === "edit" ? props.recipeId : savedRecipeId}` : "/api/recipes";
      const response = await clientFetch(endpoint, {
        method: mode === "edit" || savedRecipeId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipe),
      });

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setStatus({ type: "error", message: responseErrorMessage(payload) });
        return;
      }

      let recipeId = mode === "edit" ? props.recipeId : savedRecipeId;
      if (!recipeId) {
        const payload: unknown = await response.json().catch(() => null);
        if (typeof payload !== "object" || payload === null || !("id" in payload) || typeof payload.id !== "string") {
          setStatus({ type: "error", message: "Recipe saved, but its image could not be attached. Reload your recipe library to finish editing." });
          return;
        }
        recipeId = payload.id;
        setSavedRecipeId(recipeId);
      }

      try {
        await saveImage(recipeId);
      } catch (imageError) {
        setPendingImageSave(true);
        setStatus({
          type: "error",
          message: `Recipe saved, but the cover image could not be saved: ${imageError instanceof Error ? imageError.message : "Please try again."}`,
        });
        return;
      }

      if (mode === "create") {
        setName("");
        setDescription("");
        setServings("");
        setInstructions([{ id: nextInstructionId.current++, text: "" }]);
        setIngredients([emptyIngredient(nextIngredientId.current++)]);
        setSavedRecipeId(null);
        setImageChoice("keep");
        setImageFile(null);
        if (imageInputRef.current) {
          imageInputRef.current.value = "";
        }
        setStatus({ type: "success", message: "Recipe saved successfully." });
      } else {
        setStatus({ type: "success", message: "Recipe updated successfully." });
      }
      wasSuccessful = true;
    } catch {
      setStatus({
        type: "error",
        message: "Unable to reach the server. Please try again.",
      });
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
      props.onSubmittingChange?.(false);
    }

    if (wasSuccessful) {
      props.onSuccess?.();
      if (mode === "edit") {
        router.replace("/recipes");
      }
    }
  }

  const inputClasses =
    "mt-1 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-sm text-[#24342b] outline-none transition-colors placeholder:text-[#9aa39b] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]";
  const labelClasses = "text-sm font-bold text-[#334238]";
  const optionalClasses = "font-semibold text-[#8b958c]";
  const candidate = props.imageCandidate;
  const visibleImage = imageChoice === "upload"
    ? imagePreview
    : imageChoice === "keep" ? props.initialImageUrl : null;
  const candidatePreview = candidate?.kind === "source_url"
    ? candidate.url
    : candidate?.kind === "source_upload" ? candidateImagePreview : null;

  return (
    <form className="w-full space-y-6" onSubmit={handleSubmit}>
      <fieldset className="space-y-6" disabled={isSubmitting || pendingImageSave}>
        <legend className="sr-only">
          {mode === "edit" ? "Edit recipe" : "Create recipe"}
        </legend>

        <div>
          <label className={labelClasses} htmlFor="recipe-name">
            Recipe name
          </label>
          <input
            className={inputClasses}
            id="recipe-name"
            maxLength={200}
            name="name"
            onChange={(event) => {
              setStatus(null);
              setName(event.target.value);
            }}
            required
            type="text"
            value={name}
          />
        </div>

        <div>
          <label className={labelClasses} htmlFor="recipe-description">
            Description <span className={optionalClasses}>(optional)</span>
          </label>
          <textarea
            className={inputClasses}
            id="recipe-description"
            maxLength={2000}
            name="description"
            onChange={(event) => {
              setStatus(null);
              setDescription(event.target.value);
            }}
            rows={3}
            value={description}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClasses} htmlFor="recipe-meal-type">Meal type <span className={optionalClasses}>(optional)</span></label>
            <select className={inputClasses} id="recipe-meal-type" name="mealType" onChange={(event) => { setStatus(null); setMealType(event.target.value as typeof mealType); }} value={mealType}>
              <option value="">No meal type</option>
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snack">Snack</option>
              <option value="dessert">Dessert</option>
            </select>
          </div>
          <div>
            <label className={labelClasses} htmlFor="recipe-time-minutes">Total time in minutes <span className={optionalClasses}>(optional)</span></label>
            <input className={inputClasses} id="recipe-time-minutes" max={MAX_TIME_MINUTES} min={1} name="timeMinutes" onChange={(event) => { setStatus(null); setTimeMinutes(event.target.value); }} step={1} type="number" value={timeMinutes} />
          </div>
          <div>
            <label className={labelClasses} htmlFor="recipe-servings">Servings <span className={optionalClasses}>(optional)</span></label>
            <input className={inputClasses} id="recipe-servings" max={10000} min={1} name="servings" onChange={(event) => { setStatus(null); setServings(event.target.value); }} step={1} type="number" value={servings} />
            <p className="mt-1 text-xs text-[#6f7a71]">How many people one full recipe batch serves.</p>
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className={labelClasses}>Cover image <span className={optionalClasses}>(optional)</span></legend>
          {candidatePreview ? (
            <figure>
              <img alt="Suggested recipe cover" className="aspect-[4/3] w-full max-w-64 rounded-xl object-cover" src={candidatePreview} />
              <figcaption className="mt-1 text-xs text-[#6f7a71]">Suggested image from the recipe source. Choose whether to use it.</figcaption>
            </figure>
          ) : null}
          {visibleImage ? (
            <img alt="Selected recipe cover preview" className="aspect-[4/3] w-full max-w-64 rounded-xl object-cover" src={visibleImage} />
          ) : !candidatePreview ? <p className="text-sm text-[#6f7a71]">No cover image selected.</p> : null}
          {candidate ? (
            <label className="flex items-center gap-2 text-sm font-semibold text-[#334238]">
              <input checked={imageChoice === "suggested"} onChange={() => { setImageChoice("suggested"); setStatus(null); }} type="radio" name="recipe-image-choice" />
              Use suggested image
            </label>
          ) : null}
          {props.initialImageUrl ? (
            <label className="flex items-center gap-2 text-sm font-semibold text-[#334238]">
              <input checked={imageChoice === "keep"} onChange={() => { setImageChoice("keep"); setStatus(null); }} type="radio" name="recipe-image-choice" />
              Keep current image
            </label>
          ) : null}
          <div>
            <label className={labelClasses} htmlFor="recipe-cover-image">Upload or replace image</label>
            <input accept="image/jpeg,image/png,image/webp" className={inputClasses} id="recipe-cover-image" onChange={handleImageChange} ref={imageInputRef} type="file" />
            <p className="mt-1 text-xs text-[#6f7a71]">JPEG, PNG, or WebP, up to 3 MiB.</p>
          </div>
          {(candidate || props.initialImageUrl || imageChoice === "upload") ? (
            <label className="flex items-center gap-2 text-sm font-semibold text-[#334238]">
              <input checked={imageChoice === "omit"} onChange={() => { setImageChoice("omit"); setStatus(null); }} type="radio" name="recipe-image-choice" />
              {props.initialImageUrl ? "Remove cover image" : "Save without an image"}
            </label>
          ) : null}
        </fieldset>

        <fieldset className="space-y-4">
          {/* Floated so the button shares its line. */}
          <legend className="pt-2 min-[22.5rem]:float-left [font-family:Georgia,serif] text-xl font-bold text-[#24342b]">
            Ingredients
          </legend>
          <div className="flex justify-end">
            <button
              className="pantry-button-secondary whitespace-nowrap max-sm:px-3!"
              onClick={addIngredient}
              disabled={ingredients.length >= MAX_INGREDIENTS}
              type="button"
            >
              Add ingredient
            </button>
          </div>
          {ingredients.length >= MAX_INGREDIENTS ? (
            <p className="text-sm font-semibold text-[#6f7a71]" role="status">
              Maximum of 100 ingredients reached.
            </p>
          ) : null}

          <div className="space-y-4">
            {ingredients.map((ingredient, index) => (
              <div
                className="relative grid grid-cols-2 gap-3 border-t border-[#e5e1d8] pt-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
                key={ingredient.id}
              >
                <div className="col-span-2 sm:col-span-1">
                  <label
                    className={labelClasses}
                    htmlFor={`ingredient-name-${ingredient.id}`}
                  >
                    Ingredient {index + 1}
                  </label>
                  <input
                    className={inputClasses}
                    id={`ingredient-name-${ingredient.id}`}
                    maxLength={200}
                    name={`ingredients.${index}.name`}
                    onChange={(event) =>
                      updateIngredient(
                        ingredient.id,
                        "name",
                        event.target.value,
                      )
                    }
                    required
                    type="text"
                    value={ingredient.name}
                  />
                </div>

                <div>
                  <label
                    className={labelClasses}
                    htmlFor={`ingredient-quantity-${ingredient.id}`}
                  >
                    Quantity
                  </label>
                  <input
                    className={inputClasses}
                    id={`ingredient-quantity-${ingredient.id}`}
                    maxLength={100}
                    name={`ingredients.${index}.quantity`}
                    onChange={(event) =>
                      updateIngredient(
                        ingredient.id,
                        "quantity",
                        event.target.value,
                      )
                    }
                    placeholder="1/2 or to taste"
                    required
                    type="text"
                    value={ingredient.quantity}
                  />
                </div>

                <div>
                  <label
                    className={labelClasses}
                    htmlFor={`ingredient-unit-${ingredient.id}`}
                  >
                    Unit <span className={optionalClasses}>(optional)</span>
                  </label>
                  <input
                    className={inputClasses}
                    id={`ingredient-unit-${ingredient.id}`}
                    maxLength={100}
                    name={`ingredients.${index}.unit`}
                    onChange={(event) =>
                      updateIngredient(
                        ingredient.id,
                        "unit",
                        event.target.value,
                      )
                    }
                    type="text"
                    value={ingredient.unit}
                  />
                </div>

                <button
                  aria-label={`Remove ingredient ${index + 1}`}
                  className="h-10 rounded-lg border border-red-200 bg-white px-3 text-sm font-bold text-red-700 transition-colors hover:bg-red-50 max-sm:absolute max-sm:right-0 max-sm:top-3 max-sm:h-9 max-sm:border-transparent max-sm:bg-transparent max-sm:pr-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={ingredients.length === 1}
                  onClick={() => removeIngredient(ingredient.id)}
                  type="button"
                >
                  Remove
                </button>
                <details className="col-span-2 sm:col-span-4">
                  <summary className="cursor-pointer text-sm max-sm:py-2 font-semibold text-[#35644f]">Additional Info (optional)</summary>
                  <p className="mt-2 text-xs text-[#6f7a71]">These details help compare ingredients. The name above stays as you entered it.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className={labelClasses} htmlFor={`ingredient-brand-${ingredient.id}`}>Brand</label>
                      <input
                        className={inputClasses}
                        id={`ingredient-brand-${ingredient.id}`}
                        maxLength={100}
                        name={`ingredients.${index}.brand`}
                        onChange={(event) => updateIngredient(ingredient.id, "brand", event.target.value)}
                        type="text"
                        value={ingredient.brand}
                      />
                    </div>
                    <div>
                      <label className={labelClasses} htmlFor={`ingredient-modifiers-${ingredient.id}`}>Preparation</label>
                      <input
                        className={inputClasses}
                        id={`ingredient-modifiers-${ingredient.id}`}
                        maxLength={200}
                        name={`ingredients.${index}.modifiers`}
                        onChange={(event) => updateIngredient(ingredient.id, "modifiers", event.target.value)}
                        placeholder="finely chopped, drained"
                        type="text"
                        value={ingredient.modifiers}
                      />
                    </div>
                    <div>
                      <label className={labelClasses} htmlFor={`ingredient-package-quantity-${ingredient.id}`}>Size per package</label>
                      <input
                        className={inputClasses}
                        id={`ingredient-package-quantity-${ingredient.id}`}
                        inputMode="decimal"
                        maxLength={20}
                        name={`ingredients.${index}.packageQuantity`}
                        onChange={(event) => updateIngredient(ingredient.id, "packageQuantity", event.target.value)}
                        placeholder="15"
                        type="text"
                        value={ingredient.packageQuantity}
                      />
                    </div>
                    <div>
                      <label className={labelClasses} htmlFor={`ingredient-package-unit-${ingredient.id}`}>Package size unit</label>
                      <select
                        className={inputClasses}
                        id={`ingredient-package-unit-${ingredient.id}`}
                        name={`ingredients.${index}.packageUnit`}
                        onChange={(event) => updateIngredient(ingredient.id, "packageUnit", event.target.value)}
                        value={ingredient.packageUnit}
                      >
                        <option value="">No size unit</option>
                        <option value="oz">oz</option>
                        <option value="g">g</option>
                        <option value="lb">lb</option>
                        <option value="kg">kg</option>
                        <option value="fl oz">fl oz</option>
                        <option value="ml">ml</option>
                        <option value="l">l</option>
                      </select>
                    </div>
                  </div>
                </details>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="[font-family:Georgia,serif] text-xl font-bold text-[#24342b]">Instructions</legend>
          <p className="text-sm text-[#6f7a71]">Add each step in the order it should be followed.</p>
          <ol className="space-y-4">
            {instructions.map((step, index) => (
              <li className="border-t border-[#e5e1d8] pt-4" key={step.id}>
                <label className={labelClasses} htmlFor={`recipe-instruction-${step.id}`}>
                  Step {index + 1}
                </label>
                <textarea
                  className={inputClasses}
                  id={`recipe-instruction-${step.id}`}
                  maxLength={20000}
                  name={`instructions.${index}`}
                  onChange={(event) => updateInstruction(step.id, event.target.value)}
                  required
                  rows={3}
                  value={step.text}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button aria-label={`Move step ${index + 1} up`} className="pantry-button-secondary max-sm:px-3!" disabled={index === 0} onClick={() => moveInstruction(index, -1)} type="button">Move up</button>
                  <button aria-label={`Move step ${index + 1} down`} className="pantry-button-secondary max-sm:px-3!" disabled={index === instructions.length - 1} onClick={() => moveInstruction(index, 1)} type="button">Move down</button>
                  <button aria-label={`Remove step ${index + 1}`} className="pantry-button-secondary text-[#a74336]! max-sm:px-3!" disabled={instructions.length === 1} onClick={() => removeInstruction(step.id)} type="button">Remove</button>
                </div>
              </li>
            ))}
          </ol>
          <button className="pantry-button-secondary" disabled={instructions.length >= MAX_INSTRUCTIONS} onClick={addInstruction} type="button">Add step</button>
          {instructions.length >= MAX_INSTRUCTIONS ? <p className="text-sm font-semibold text-[#6f7a71]" role="status">Maximum of 100 steps reached.</p> : null}
        </fieldset>

      </fieldset>

      <div className={props.onCancel ? "sticky bottom-0 z-20 -mx-5 flex flex-wrap gap-3 border-t border-[#e5e1d8] bg-[#fbfaf6] px-5 py-4 shadow-[0_-8px_20px_rgba(36,52,43,0.06)] sm:-mx-7 sm:px-7" : ""}>
        <button className="pantry-button-primary" disabled={isSubmitting} type="submit">
          {isSubmitting ? mode === "edit" ? "Updating..." : "Saving..." : mode === "edit" ? "Update recipe" : "Save recipe"}
        </button>
        {props.onCancel ? <button className="pantry-button-secondary" disabled={isSubmitting} onClick={props.onCancel} type="button">Cancel</button> : null}
      </div>

      {pendingImageSave ? (
        <div className="flex flex-wrap gap-3">
          <button
            className="pantry-button-primary"
            disabled={isSubmitting}
            onClick={() => void retryImageSave()}
            type="button"
          >
            {isSubmitting ? "Retrying image..." : "Retry image save"}
          </button>
          <button
            className="min-h-11 rounded-xl border border-[#ded9cf] px-5 text-sm font-bold text-[#35644f] disabled:opacity-60"
            disabled={isSubmitting}
            onClick={() => {
              setPendingImageSave(false);
              setSavedRecipeId(null);
              if (mode === "create") {
                setName("");
                setDescription("");
                setInstructions([{ id: nextInstructionId.current++, text: "" }]);
                setIngredients([emptyIngredient(nextIngredientId.current++)]);
                setImageFile(null);
                if (imageInputRef.current) {
                  imageInputRef.current.value = "";
                }
                setImageChoice("keep");
              }
              setStatus({ type: "success", message: "Recipe saved. Its cover image was not changed." });
              props.onSuccess?.();
              if (mode === "edit") {
                router.replace("/recipes");
              }
            }}
            type="button"
          >
            Continue without image
          </button>
        </div>
      ) : null}

      {status ? (
        <p
          className={
            status.type === "success"
              ? "rounded-xl border border-[#d9e7d9] bg-[#f2f7f1] px-4 py-3 text-sm font-semibold text-[#35644f]"
              : "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
          }
          role={status.type === "error" ? "alert" : "status"}
        >
          {status.message}
        </p>
      ) : null}
    </form>
  );
}
