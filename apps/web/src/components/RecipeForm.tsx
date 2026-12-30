"use client";

import { clientFetch } from "@/lib/client-cache";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import ActionIcon from "@/components/ActionIcon";
import PhotoPicker, { useFilePreview } from "@/components/PhotoPicker";
import {
  emptyIngredient, initialIngredientRows, initialInstructionRows, isRecipeUnchanged, toRecipeBody,
  type IngredientRow, type InstructionRow, type RecipeFormValues,
} from "@/lib/recipe-form-values";
import { prepareCoverPhoto } from "@/lib/recipe-import-image";

export type { RecipeFormValues };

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

type SubmissionStatus =
  | { type: "success"; message: string }
  | { type: "error"; message: string }
  | null;

const MAX_INGREDIENTS = 100;
const MAX_INSTRUCTIONS = 100;
const MAX_TIME_MINUTES = 2_147_483_647;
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
  const preparedCoverRef = useRef<{ file: File; ready: Promise<File> } | null>(null);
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
  const [savedRecipeId, setSavedRecipeId] = useState<string | null>(null);
  const [pendingImageSave, setPendingImageSave] = useState(false);
  const router = useRouter();
  const onDraftChange = props.onDraftChange;
  useEffect(() => {
    onDraftChange?.({ name, description, instructions, mealType, timeMinutes, servings, ingredients, imageChoice, imageFile });
  }, [onDraftChange, name, description, instructions, mealType, timeMinutes, servings, ingredients, imageChoice, imageFile]);

  /** Shrinks a cover photo once. Starting when it is chosen means saving rarely has to wait. */
  function coverUpload(file: File) {
    if (preparedCoverRef.current?.file !== file) {
      const ready = prepareCoverPhoto(file);
      // A photo that cannot be prepared is reported when it is saved.
      ready.catch(() => undefined);
      preparedCoverRef.current = { file, ready };
    }
    return preparedCoverRef.current.ready;
  }

  function selectCover(file: File) {
    void coverUpload(file);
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
    body.set("file", await coverUpload(file));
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

    const id = nextIngredientId.current++;
    setStatus(null);
    setIngredients((current) => [...current, emptyIngredient(id)]);
    requestAnimationFrame(() => document.getElementById(`ingredient-name-${id}`)?.focus());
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
    const id = nextInstructionId.current++;
    setInstructions((current) => [...current, { id, text: "" }]);
    requestAnimationFrame(() => document.getElementById(`recipe-instruction-${id}`)?.focus());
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

    const recipe = toRecipeBody({
      name, description, instructions, mealType, timeMinutes, servings, ingredients,
      sourceUrl: mode === "create" ? props.initialValues?.sourceUrl : null,
    });
    const { name: trimmedName, instructions: trimmedInstructions, ingredients: normalizedIngredients } = recipe;
    const { timeMinutes: parsedTimeMinutes, servings: parsedServings } = recipe;

    if (
      !trimmedName ||
      trimmedInstructions.some((step) => !step) ||
      normalizedIngredients.some((ingredient) => !ingredient.name)
    ) {
      setStatus({
        type: "error",
        message: "Add a recipe name, and fill in every ingredient name and step.",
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
      (recipe.description?.length ?? 0) > 2000 ||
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

    const isUnchanged = props.mode === "edit" && isRecipeUnchanged(recipe, props.initialValues);
    let wasSuccessful = false;

    try {
      const endpoint =
        mode === "edit" || savedRecipeId ? `/api/recipes/${mode === "edit" ? props.recipeId : savedRecipeId}` : "/api/recipes";
      // Changing only the photo leaves the recipe itself alone.
      const response = isUnchanged ? null : await clientFetch(endpoint, {
        method: mode === "edit" || savedRecipeId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(recipe),
      });

      if (response && !response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setStatus({ type: "error", message: responseErrorMessage(payload) });
        return;
      }

      let recipeId = mode === "edit" ? props.recipeId : savedRecipeId;
      if (!recipeId) {
        const payload: unknown = await response?.json().catch(() => null);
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
        // With nothing else saved, the form stays open so another photo can be chosen.
        setPendingImageSave(!isUnchanged);
        setStatus({
          type: "error",
          message: `${isUnchanged ? "The" : "Recipe saved, but the"} cover image could not be saved: ${imageError instanceof Error ? imageError.message : "Please try again."}`,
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

  const optionalClasses = "font-semibold text-[#6f7a71]";
  const candidate = props.imageCandidate;
  const uploadPreview = useFilePreview(imageChoice === "upload" ? imageFile : null);
  const candidateFilePreview = useFilePreview(candidate?.kind === "source_upload" ? candidate.file : null);
  const candidatePreview = candidate?.kind === "source_url" ? candidate.url : candidateFilePreview;
  const savedImageUrl = props.initialImageUrl ?? null;
  const coverUrl = imageChoice === "upload" ? uploadPreview
    : imageChoice === "suggested" ? candidatePreview
      : imageChoice === "keep" ? savedImageUrl : null;
  const chooseImage = (choice: ImageChoice) => {
    setImageChoice(choice);
    setStatus(null);
  };

  return (
    <form className="w-full space-y-5" onSubmit={handleSubmit}>
      <fieldset className="min-w-0 space-y-5" disabled={isSubmitting || pendingImageSave}>
        <legend className="sr-only">
          {mode === "edit" ? "Edit recipe" : "Create recipe"}
        </legend>

        <section className="pantry-card space-y-4">
          <div>
            <label className="pantry-label" htmlFor="recipe-name">Recipe name</label>
            <input
              className="pantry-input [font-family:Georgia,serif] text-xl! font-bold"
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
            <label className="pantry-label" htmlFor="recipe-description">
              Description <span className={optionalClasses}>(optional)</span>
            </label>
            <textarea
              className="pantry-input"
              id="recipe-description"
              maxLength={2000}
              name="description"
              onChange={(event) => {
                setStatus(null);
                setDescription(event.target.value);
              }}
              rows={2}
              value={description}
            />
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div className="max-sm:col-span-2">
              <label className="pantry-label" htmlFor="recipe-meal-type">Meal type</label>
              <select className="pantry-input" id="recipe-meal-type" name="mealType" onChange={(event) => { setStatus(null); setMealType(event.target.value as typeof mealType); }} value={mealType}>
                <option value="">Not set</option>
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
                <option value="snack">Snack</option>
                <option value="dessert">Dessert</option>
              </select>
            </div>
            <div>
              <label className="pantry-label" htmlFor="recipe-time-minutes">Total minutes</label>
              <input className="pantry-input" id="recipe-time-minutes" max={MAX_TIME_MINUTES} min={1} name="timeMinutes" onChange={(event) => { setStatus(null); setTimeMinutes(event.target.value); }} placeholder="Optional" step={1} type="number" value={timeMinutes} />
            </div>
            <div>
              <label className="pantry-label" htmlFor="recipe-servings">Servings</label>
              <input className="pantry-input" id="recipe-servings" max={10000} min={1} name="servings" onChange={(event) => { setStatus(null); setServings(event.target.value); }} placeholder="Optional" step={1} type="number" value={servings} />
            </div>
          </div>
        </section>

        <section aria-labelledby="recipe-cover-title" className="pantry-card space-y-4">
          <h3 className="pantry-card-title" id="recipe-cover-title">Cover photo</h3>
          {candidatePreview && imageChoice !== "suggested" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[1.25rem] bg-[#e8f1e9] p-3">
              <img alt="Suggested recipe cover" className="size-20 shrink-0 rounded-xl object-cover" src={candidatePreview} />
              <p className="min-w-32 flex-1 text-sm font-semibold leading-5 text-[#285843]">This photo came with the recipe.</p>
              <button className="pantry-button-secondary" data-form-edit onClick={() => chooseImage("suggested")} type="button">Use this photo</button>
            </div>
          ) : null}
          <PhotoPicker
            actions={<>
              {coverUrl ? <button className="pantry-button-secondary text-[#a74336]!" data-form-edit onClick={() => chooseImage("omit")} type="button">Remove photo</button> : null}
              {savedImageUrl && imageChoice !== "keep" ? <button className="pantry-button-secondary" data-form-edit onClick={() => chooseImage("keep")} type="button">Keep current photo</button> : null}
            </>}
            emptyHint={savedImageUrl && imageChoice === "omit" ? "The current photo will be removed when you save." : undefined}
            emptyTitle={savedImageUrl && imageChoice === "omit" ? "No cover photo" : "Add a cover photo"}
            id="recipe-cover-image"
            imageAlt="Recipe cover"
            imageUrl={coverUrl}
            label="Cover photo"
            onSelect={selectCover}
          />
        </section>

        <section aria-labelledby="recipe-ingredients-title" className="pantry-card">
          <h3 className="pantry-card-title" id="recipe-ingredients-title">Ingredients</h3>
          <p className="mt-1 text-sm leading-6 text-[#6f7a71]">Leave the quantity and unit blank if the recipe doesn’t give them.</p>
          <div aria-hidden="true" className="mt-4 hidden grid-cols-[minmax(0,1fr)_7rem_7rem_2.75rem] gap-2 sm:grid">
            {["Ingredient", "Quantity", "Unit"].map((column) => <span className="pantry-label mb-0!" key={column}>{column}</span>)}
          </div>
          <ul className="mt-2 max-sm:mt-4">
            {ingredients.map((ingredient, index) => (
              <li
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-x-2 gap-y-2 py-3 max-sm:border-t max-sm:border-[#e5e1d8] sm:grid-cols-[minmax(0,1fr)_7rem_7rem_2.75rem] sm:py-1.5"
                key={ingredient.id}
              >
                <input
                  aria-label={`Ingredient ${index + 1}`}
                  className="pantry-input max-sm:col-span-2"
                  id={`ingredient-name-${ingredient.id}`}
                  maxLength={200}
                  name={`ingredients.${index}.name`}
                  onChange={(event) => updateIngredient(ingredient.id, "name", event.target.value)}
                  placeholder="Ingredient"
                  required
                  type="text"
                  value={ingredient.name}
                />
                <input
                  aria-label={`Ingredient ${index + 1} quantity (optional)`}
                  className="pantry-input max-sm:row-start-2"
                  id={`ingredient-quantity-${ingredient.id}`}
                  maxLength={100}
                  name={`ingredients.${index}.quantity`}
                  onChange={(event) => updateIngredient(ingredient.id, "quantity", event.target.value)}
                  placeholder="Quantity"
                  type="text"
                  value={ingredient.quantity}
                />
                <input
                  aria-label={`Ingredient ${index + 1} unit (optional)`}
                  className="pantry-input max-sm:row-start-2"
                  id={`ingredient-unit-${ingredient.id}`}
                  maxLength={100}
                  name={`ingredients.${index}.unit`}
                  onChange={(event) => updateIngredient(ingredient.id, "unit", event.target.value)}
                  placeholder="Unit"
                  type="text"
                  value={ingredient.unit}
                />
                <button
                  aria-label={`Remove ingredient ${index + 1}`}
                  className="pantry-row-button pantry-row-button-danger max-sm:col-start-3 max-sm:row-start-1"
                  data-form-edit
                  disabled={ingredients.length === 1}
                  onClick={() => removeIngredient(ingredient.id)}
                  type="button"
                >
                  <ActionIcon action="delete" className="size-5" />
                </button>
                <details className="pantry-more col-span-full">
                  <summary>More details</summary>
                  <div className="mb-2 mt-2 grid gap-4 rounded-[1.25rem] bg-[#f4f6f1] p-4 sm:grid-cols-2">
                    <div>
                      <label className="pantry-label" htmlFor={`ingredient-brand-${ingredient.id}`}>Brand</label>
                      <input
                        className="pantry-input"
                        id={`ingredient-brand-${ingredient.id}`}
                        maxLength={100}
                        name={`ingredients.${index}.brand`}
                        onChange={(event) => updateIngredient(ingredient.id, "brand", event.target.value)}
                        type="text"
                        value={ingredient.brand}
                      />
                    </div>
                    <div>
                      <label className="pantry-label" htmlFor={`ingredient-modifiers-${ingredient.id}`}>Preparation</label>
                      <input
                        className="pantry-input"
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
                      <label className="pantry-label" htmlFor={`ingredient-package-quantity-${ingredient.id}`}>Size per package</label>
                      <input
                        className="pantry-input"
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
                      <label className="pantry-label" htmlFor={`ingredient-package-unit-${ingredient.id}`}>Package size unit</label>
                      <select
                        className="pantry-input"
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
              </li>
            ))}
          </ul>
          <button className="pantry-add-row mt-3" data-form-edit disabled={ingredients.length >= MAX_INGREDIENTS} onClick={addIngredient} type="button">
            <ActionIcon action="add" className="size-5" />
            Add ingredient
          </button>
          {ingredients.length >= MAX_INGREDIENTS ? <p className="mt-3 text-sm font-semibold text-[#6f7a71]" role="status">Maximum of 100 ingredients reached.</p> : null}
        </section>

        <section aria-labelledby="recipe-steps-title" className="pantry-card">
          <h3 className="pantry-card-title" id="recipe-steps-title">Steps</h3>
          <ol className="mt-4 space-y-4">
            {instructions.map((step, index) => (
              <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3" key={step.id}>
                <span aria-hidden="true" className="mt-1.5 flex size-8 items-center justify-center rounded-full bg-[#1d4435] [font-family:Georgia,serif] text-sm font-bold text-[#fff4df]">{index + 1}</span>
                <textarea
                  aria-label={`Step ${index + 1}`}
                  className="pantry-input"
                  id={`recipe-instruction-${step.id}`}
                  maxLength={20000}
                  name={`instructions.${index}`}
                  onChange={(event) => updateInstruction(step.id, event.target.value)}
                  placeholder="Describe this step"
                  required
                  rows={3}
                  value={step.text}
                />
                <div className="col-start-2 mt-1 flex justify-end">
                  <button aria-label={`Move step ${index + 1} up`} className="pantry-row-button" data-form-edit disabled={index === 0} onClick={() => moveInstruction(index, -1)} type="button"><ActionIcon action="up" className="size-5" /></button>
                  <button aria-label={`Move step ${index + 1} down`} className="pantry-row-button" data-form-edit disabled={index === instructions.length - 1} onClick={() => moveInstruction(index, 1)} type="button"><ActionIcon action="down" className="size-5" /></button>
                  <button aria-label={`Remove step ${index + 1}`} className="pantry-row-button pantry-row-button-danger" data-form-edit disabled={instructions.length === 1} onClick={() => removeInstruction(step.id)} type="button"><ActionIcon action="delete" className="size-5" /></button>
                </div>
              </li>
            ))}
          </ol>
          <button className="pantry-add-row mt-3" data-form-edit disabled={instructions.length >= MAX_INSTRUCTIONS} onClick={addInstruction} type="button">
            <ActionIcon action="add" className="size-5" />
            Add step
          </button>
          {instructions.length >= MAX_INSTRUCTIONS ? <p className="mt-3 text-sm font-semibold text-[#6f7a71]" role="status">Maximum of 100 steps reached.</p> : null}
        </section>
      </fieldset>

      <div className={props.onCancel ? "pantry-dialog-actions" : ""}>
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
            className="pantry-button-secondary"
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
