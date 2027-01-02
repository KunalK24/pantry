"use client";

import { findBankIngredient, isIngredientNamesResponse } from "@pantry/shared/ingredient-bank";
import { estimateUseBy } from "@pantry/shared/shelf-life";

import ActionIcon from "@/components/ActionIcon";
import ChoiceWithCustomField from "@/components/ChoiceWithCustomField";
import IngredientNameInput from "@/components/IngredientNameInput";
import UseByDateInput from "@/components/UseByDateInput";
import { clientFetch } from "@/lib/client-cache";
import { formatLocalDate } from "@/lib/week";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type SubmitEvent } from "react";

export type PantryItemFormValues = {
  name: string;
  quantity: string;
  unit: string;
  brand?: string | null;
  modifiers?: string[];
  packageQuantity?: string | null;
  packageUnit?: string | null;
  location: string;
  expiresOn: string;
};

/** Common storage spots. People can also name their own. */
export const PANTRY_LOCATIONS = [
  "Fridge",
  "Freezer",
  "Pantry",
  "Cupboard",
  "Spice Cabinet",
  "Counter",
] as const;

/** Units the pantry matcher understands. People can also type their own. */
export const PANTRY_UNITS = [
  "g", "kg", "oz", "lb", "ml", "l", "fl oz", "cup", "tbsp", "tsp",
  "piece", "can", "jar", "bottle", "box", "bag", "carton", "package", "bunch", "clove", "slice",
] as const;

type PantryItemFormProps =
  | { mode?: "create"; initialValues?: never; pantryItemId?: never }
  | {
      mode: "edit";
      initialValues: PantryItemFormValues;
      pantryItemId: string;
    };

type PantryItemFormCallbacks = {
  hideIntro?: boolean;
  /** Adds a Cancel button and keeps the buttons in view, for a form inside a dialog. */
  onCancel?: () => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
  onSuccess?: (addAnother: boolean) => void;
};

type SubmissionStatus =
  | { type: "success"; message: string }
  | { type: "error"; message: string }
  | null;

function responseErrorMessage(payload: unknown, status: number) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  if (status === 409) {
    return "That ingredient is already in your pantry.";
  }

  return "Unable to save this pantry item. Please try again.";
}

export default function PantryItemForm(
  props: PantryItemFormProps & PantryItemFormCallbacks,
) {
  const mode = props.mode ?? "create";
  const initialValues = mode === "edit" ? props.initialValues : undefined;
  const [name, setName] = useState(initialValues?.name ?? "");
  const [quantity, setQuantity] = useState(initialValues?.quantity ?? "");
  const [unit, setUnit] = useState(initialValues?.unit ?? "");
  const [brand, setBrand] = useState(initialValues?.brand ?? "");
  const [modifiers, setModifiers] = useState(initialValues?.modifiers?.join(", ") ?? "");
  const [packageQuantity, setPackageQuantity] = useState(initialValues?.packageQuantity ?? "");
  const [packageUnit, setPackageUnit] = useState(initialValues?.packageUnit ?? "");
  const [editedStructuredFields, setEditedStructuredFields] = useState<string[]>([]);
  // Null until someone picks or clears a location. Until then it is where the bank says this food is kept.
  const [chosenLocation, setChosenLocation] = useState<string | null>(initialValues?.location ?? null);
  const location = chosenLocation ?? findBankIngredient(name)?.location ?? "";
  // Null until someone picks or clears a date. Until then the estimate follows the name, unit and location.
  const [chosenExpiry, setChosenExpiry] = useState<string | null>(initialValues?.expiresOn ?? null);
  const expiresOn = chosenExpiry ?? estimateUseBy({ name, unit, location }, formatLocalDate(new Date()));
  // Bumped after "add another" so the unit and location fields go back to their lists.
  const [formRound, setFormRound] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<SubmissionStatus>(null);
  const [pantryNames, setPantryNames] = useState<string[]>([]);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (mode !== "create") {return;}
    const controller = new AbortController();
    async function loadPantryNames() {
      const response = await clientFetch("/api/ingredient-names", { signal: controller.signal });
      const payload: unknown = response.ok ? await response.json() : null;
      if (!controller.signal.aborted && isIngredientNamesResponse(payload)) {
        setPantryNames(payload.names);
      }
    }
    // These only mark what is already in the pantry, so the form still works without them.
    void loadPantryNames().catch(() => undefined);
    return () => controller.abort();
  }, [mode]);

  function adjustQuantity(change: number) {
    const current = quantity.trim() === "" ? 0 : Number(quantity);
    if (!Number.isFinite(current)) {return;}
    updateField(setQuantity, String(Math.max(0, current + change)));
  }

  function updateField(setter: (value: string) => void, value: string) {
    setStatus(null);
    setter(value);
  }

  function updateStructuredField(field: string, setter: (value: string) => void, value: string) {
    updateField(setter, value);
    setEditedStructuredFields((current) => current.includes(field) ? current : [...current, field]);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    const addAnother = mode === "create" && (event.nativeEvent as Event & { submitter?: HTMLElement | null }).submitter?.getAttribute("data-add-another") === "true";

    const trimmedName = name.trim();
    const trimmedQuantity = quantity.trim();
    const trimmedUnit = unit.trim();
    const trimmedBrand = brand.trim();
    const parsedModifiers = modifiers.split(",").map((value) => value.trim()).filter(Boolean);
    const trimmedPackageQuantity = packageQuantity.trim();
    const trimmedPackageUnit = packageUnit.trim();
    const nameChanged = trimmedName !== (initialValues?.name ?? "").trim();
    const shouldSendBrand = !nameChanged || editedStructuredFields.includes("brand");
    const shouldSendModifiers = !nameChanged || editedStructuredFields.includes("modifiers");
    const shouldSendPackage = !nameChanged || editedStructuredFields.includes("packageQuantity") || editedStructuredFields.includes("packageUnit");

    if (!trimmedName) {
      setStatus({
        type: "error",
        message: "Enter an ingredient name before saving.",
      });
      return;
    }

    if (Boolean(trimmedPackageQuantity) !== Boolean(trimmedPackageUnit) ||
      (trimmedPackageQuantity !== "" && (!Number.isFinite(Number(trimmedPackageQuantity)) || Number(trimmedPackageQuantity) <= 0))) {
      setStatus({ type: "error", message: "Enter a positive package size and its unit together." });
      return;
    }

    if (
      trimmedName.length > 200 ||
      trimmedQuantity.length > 100 ||
      trimmedUnit.length > 100 ||
      trimmedBrand.length > 100 ||
      trimmedPackageQuantity.length > 20 ||
      parsedModifiers.length > 10 ||
      parsedModifiers.some((modifier) => modifier.length > 100)
    ) {
      setStatus({
        type: "error",
        message:
          "Some pantry item fields are too long. Shorten them before saving.",
      });
      return;
    }

    setIsSubmitting(true);
    props.onSubmittingChange?.(true);

    const pantryItem = {
      name: trimmedName,
      ...(trimmedQuantity ? { quantity: trimmedQuantity } : {}),
      ...(trimmedUnit ? { unit: trimmedUnit } : {}),
      ...(shouldSendBrand ? { brand: trimmedBrand || null } : {}),
      ...(shouldSendModifiers ? { modifiers: parsedModifiers } : {}),
      ...(shouldSendPackage ? { packageQuantity: trimmedPackageQuantity || null, packageUnit: trimmedPackageUnit || null } : {}),
      location: location.trim() || null,
      expiresOn: expiresOn || null,
    };
    let wasSuccessful = false;

    try {
      const endpoint =
        mode === "edit"
          ? `/api/pantry-items/${props.pantryItemId}`
          : "/api/pantry-items";
      const response = await clientFetch(endpoint, {
        method: mode === "edit" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pantryItem),
      });

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        setStatus({
          type: "error",
          message: responseErrorMessage(payload, response.status),
        });
        return;
      }

      if (mode === "create") {
        setName("");
        setQuantity("");
        setUnit("");
        setBrand("");
        setModifiers("");
        setPackageQuantity("");
        setPackageUnit("");
        setEditedStructuredFields([]);
        if (!addAnother) {setChosenLocation(null);}
        setPantryNames((current) => [trimmedName, ...current]);
        setFormRound((round) => round + 1);
        setChosenExpiry(null);
        setStatus({
          type: "success",
          message: "Pantry item added successfully.",
        });
      } else {
        setStatus({
          type: "success",
          message: "Pantry item updated successfully.",
        });
      }
      wasSuccessful = true;
    } catch {
      setStatus({
        type: "error",
        message: "Unable to reach the server. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
      props.onSubmittingChange?.(false);
    }

    if (wasSuccessful) {
      props.onSuccess?.(addAnother);
      if (addAnother) {requestAnimationFrame(() => nameInputRef.current?.focus());}
      if (mode === "edit" && !props.onSuccess) {
        router.replace("/pantry");
      }
    }
  }

  const inputClasses = "pantry-input";
  const nameClasses = `${inputClasses} [font-family:Georgia,serif] text-xl! font-bold`;
  const labelClasses = "pantry-label";
  const optionalClasses = "font-semibold text-[#6f7a71]";

  return (
    <form className="w-full space-y-5" onSubmit={handleSubmit}>
      <fieldset className="min-w-0 space-y-5" disabled={isSubmitting}>
        {props.hideIntro ? (
          <legend className="sr-only">
            {mode === "edit" ? "Edit pantry item" : "Add pantry item"}
          </legend>
        ) : (
          <>
            <legend className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]">
              {mode === "edit" ? "Edit pantry item" : "Add pantry item"}
            </legend>

            <p className="text-sm leading-6 text-[#6f7a71]">
              Track what is currently available in your pantry.
            </p>
          </>
        )}

        <section className="pantry-card space-y-4">
        <div>
          <label className={labelClasses} htmlFor="pantry-item-name">
            Ingredient name
          </label>
          {mode === "create" ? (
            <IngredientNameInput
              className={nameClasses}
              id="pantry-item-name"
              inputRef={nameInputRef}
              onChange={(value) => updateField(setName, value)}
              pantryNames={pantryNames}
              value={name}
            />
          ) : (
            <input
              autoComplete="off"
              className={nameClasses}
              id="pantry-item-name"
              maxLength={200}
              name="name"
              onChange={(event) => updateField(setName, event.target.value)}
              required
              type="text"
              value={name}
            />
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClasses} htmlFor="pantry-item-quantity">
              Quantity <span className={optionalClasses}>(optional)</span>
            </label>
            <div className="flex items-center gap-1">
              <button aria-label="Decrease quantity by one" className="pantry-row-button" data-form-edit disabled={quantity.trim() !== "" && !Number.isFinite(Number(quantity))} onClick={() => adjustQuantity(-1)} type="button"><ActionIcon action="subtract" className="size-5" /></button>
              <input
                className={inputClasses}
                id="pantry-item-quantity"
                maxLength={100}
                name="quantity"
                onChange={(event) => updateField(setQuantity, event.target.value)}
                placeholder="1/2 or one bag"
                type="text"
                value={quantity}
              />
              <button aria-label="Increase quantity by one" className="pantry-row-button" data-form-edit disabled={quantity.trim() !== "" && !Number.isFinite(Number(quantity))} onClick={() => adjustQuantity(1)} type="button"><ActionIcon action="add" className="size-5" /></button>
            </div>
          </div>

          <div>
            <label className={labelClasses} htmlFor="pantry-item-unit">
              Unit <span className={optionalClasses}>(optional)</span>
            </label>
            <ChoiceWithCustomField
              className={inputClasses}
              customPlaceholder="sprigs"
              id="pantry-item-unit"
              key={`unit-${formRound}`}
              maxLength={100}
              name="unit"
              noneLabel="No unit"
              onChange={(value) => updateField(setUnit, value)}
              options={PANTRY_UNITS}
              value={unit}
            />
          </div>
        </div>

        <details className="pantry-more">
          <summary>More details</summary>
          <p className="mt-2 text-xs text-[#6f7a71]">These details help compare pantry stock with recipes. The name above stays as you entered it.</p>
          <div className="mt-3 grid gap-4 rounded-[1.25rem] bg-[#f4f6f1] p-4 sm:grid-cols-2">
            <div>
              <label className={labelClasses} htmlFor="pantry-item-brand">Brand</label>
              <input
                className={inputClasses}
                id="pantry-item-brand"
                maxLength={100}
                name="brand"
                onChange={(event) => updateStructuredField("brand", setBrand, event.target.value)}
                type="text"
                value={brand}
              />
            </div>
            <div>
              <label className={labelClasses} htmlFor="pantry-item-modifiers">Preparation</label>
              <input
                className={inputClasses}
                id="pantry-item-modifiers"
                maxLength={200}
                name="modifiers"
                onChange={(event) => updateStructuredField("modifiers", setModifiers, event.target.value)}
                placeholder="diced, drained"
                type="text"
                value={modifiers}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              <div>
                <label className={labelClasses} htmlFor="pantry-item-package-quantity">Size per package</label>
                <input
                  className={inputClasses}
                  id="pantry-item-package-quantity"
                  inputMode="decimal"
                  maxLength={20}
                  name="packageQuantity"
                  onChange={(event) => updateStructuredField("packageQuantity", setPackageQuantity, event.target.value)}
                  placeholder="15"
                  type="text"
                  value={packageQuantity}
                />
              </div>
              <div>
                <label className={labelClasses} htmlFor="pantry-item-package-unit">Unit</label>
                <select
                  className={inputClasses}
                  id="pantry-item-package-unit"
                  name="packageUnit"
                  onChange={(event) => updateStructuredField("packageUnit", setPackageUnit, event.target.value)}
                  value={packageUnit}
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
          </div>
        </details>
        </section>

        <section aria-labelledby="pantry-item-storage-title" className="pantry-card space-y-4">
          <h3 className="pantry-card-title" id="pantry-item-storage-title">Storage</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClasses} htmlFor="pantry-item-location">
              Location <span className={optionalClasses}>(optional)</span>
            </label>
            <ChoiceWithCustomField
              className={inputClasses}
              customPlaceholder="Garage shelf"
              id="pantry-item-location"
              key={`location-${formRound}`}
              maxLength={60}
              name="location"
              noneLabel="No location"
              onChange={(value) => updateField(setChosenLocation, value)}
              options={PANTRY_LOCATIONS}
              value={location}
            />
          </div>

          <div>
            <label className={labelClasses} htmlFor="pantry-item-expires-on">
              Expiration date <span className={optionalClasses}>(optional)</span>
            </label>
            <UseByDateInput
              className={inputClasses}
              id="pantry-item-expires-on"
              isEstimate={chosenExpiry === null}
              name="expiresOn"
              onChange={(value) => updateField(setChosenExpiry, value)}
              value={expiresOn}
            />
          </div>
        </div>
        </section>
      </fieldset>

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

      <div className={props.onCancel ? "pantry-dialog-actions" : "flex flex-wrap gap-3"}>
        <button className="pantry-button-primary" disabled={isSubmitting} type="submit">
          {isSubmitting
            ? mode === "edit" ? "Updating..." : "Adding..."
            : mode === "edit" ? "Update ingredient" : "Add ingredient"}
        </button>
        {mode === "create" ? <button className="pantry-button-secondary" data-add-another="true" disabled={isSubmitting} type="submit">Save & add another</button> : null}
        {props.onCancel ? <button className="pantry-button-secondary" disabled={isSubmitting} onClick={props.onCancel} type="button">Cancel</button> : null}
      </div>
    </form>
  );
}
