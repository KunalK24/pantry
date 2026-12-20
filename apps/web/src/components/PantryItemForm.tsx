"use client";

import { clientFetch } from "@/lib/client-cache";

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

export const PANTRY_LOCATIONS = [
  "Fridge",
  "Pantry",
  "Cupboard",
  "Freezer",
  "Spice Cabinet",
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
  const [location, setLocation] = useState(initialValues?.location ?? "");
  const [expiresOn, setExpiresOn] = useState(initialValues?.expiresOn ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<SubmissionStatus>(null);
  const [nameSuggestions, setNameSuggestions] = useState<string[]>([]);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (mode !== "create") {return;}
    const controller = new AbortController();
    async function loadSuggestions() {
      const results = await Promise.allSettled([
        clientFetch("/api/pantry-items", { signal: controller.signal }),
        clientFetch("/api/recipes", { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) {return;}
      const names = new Map<string, string>();
      for (const [index, result] of results.entries()) {
        if (result.status !== "fulfilled" || !result.value.ok) {continue;}
        const payload: unknown = await result.value.json().catch(() => null);
        if (!payload || typeof payload !== "object") {continue;}
        const list = index === 0 && "items" in payload ? payload.items : index === 1 && "recipes" in payload ? payload.recipes : null;
        if (!Array.isArray(list)) {continue;}
        for (const item of list) {
          const candidates = index === 0 ? [item] : item && typeof item === "object" && Array.isArray(item.ingredients) ? item.ingredients : [];
          for (const candidate of candidates) {
            if (candidate && typeof candidate === "object" && typeof candidate.name === "string") {
              const suggested = candidate.name.trim();
              if (suggested) {names.set(suggested.toLocaleLowerCase(), suggested);}
            }
          }
        }
      }
      if (!controller.signal.aborted) {setNameSuggestions([...names.values()].sort((a, b) => a.localeCompare(b)).slice(0, 300));}
    }
    void loadSuggestions();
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
      location: location || null,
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
        if (!addAnother) {setLocation("");}
        setExpiresOn("");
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

  const inputClasses =
    "mt-1 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-sm text-[#24342b] outline-none transition-colors placeholder:text-[#9aa39b] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]";
  const labelClasses = "text-sm font-bold text-[#334238]";
  const optionalClasses = "font-semibold text-[#8b958c]";

  return (
    <form className="w-full space-y-5" onSubmit={handleSubmit}>
      <fieldset className="space-y-5" disabled={isSubmitting}>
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

        <div>
          <label className={labelClasses} htmlFor="pantry-item-name">
            Ingredient name
          </label>
          <input
            autoComplete="off"
            className={inputClasses}
            id="pantry-item-name"
            list={mode === "create" ? "pantry-name-suggestions" : undefined}
            maxLength={200}
            name="name"
            onChange={(event) => updateField(setName, event.target.value)}
            required
            ref={nameInputRef}
            type="text"
            value={name}
          />
          {mode === "create" ? <datalist id="pantry-name-suggestions">{nameSuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClasses} htmlFor="pantry-item-quantity">
              Quantity <span className={optionalClasses}>(optional)</span>
            </label>
            <input
              className={inputClasses}
              id="pantry-item-quantity"
              maxLength={100}
              name="quantity"
              onChange={(event) => updateField(setQuantity, event.target.value)}
              placeholder="1/2, one bag, or to taste"
              type="text"
              value={quantity}
            />
            <div className="mt-2 flex gap-2">
              <button aria-label="Decrease quantity by one" className="pantry-button-secondary" disabled={quantity.trim() !== "" && !Number.isFinite(Number(quantity))} onClick={() => adjustQuantity(-1)} type="button">−1</button>
              <button aria-label="Increase quantity by one" className="pantry-button-secondary" disabled={quantity.trim() !== "" && !Number.isFinite(Number(quantity))} onClick={() => adjustQuantity(1)} type="button">+1</button>
            </div>
          </div>

          <div>
            <label className={labelClasses} htmlFor="pantry-item-unit">
              Unit <span className={optionalClasses}>(optional)</span>
            </label>
            <input
              className={inputClasses}
              id="pantry-item-unit"
              list="pantry-unit-suggestions"
              maxLength={100}
              name="unit"
              onChange={(event) => updateField(setUnit, event.target.value)}
              placeholder="bottle, cup, or can"
              type="text"
              value={unit}
            />
            <datalist id="pantry-unit-suggestions">{["piece", "cup", "tbsp", "tsp", "oz", "lb", "g", "kg", "ml", "l", "can", "bottle", "bag", "clove"].map((suggestion) => <option key={suggestion} value={suggestion} />)}</datalist>
          </div>
        </div>

        <details>
          <summary className="cursor-pointer text-sm font-semibold text-[#35644f]">Additional Info (optional)</summary>
          <p className="mt-2 text-xs text-[#6f7a71]">These details help compare pantry stock with recipes. The name above stays as you entered it.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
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
              <label className={labelClasses} htmlFor="pantry-item-package-unit">Package size unit</label>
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
        </details>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClasses} htmlFor="pantry-item-location">
              Location <span className={optionalClasses}>(optional)</span>
            </label>
            <select
              className={inputClasses}
              id="pantry-item-location"
              name="location"
              onChange={(event) => updateField(setLocation, event.target.value)}
              value={location}
            >
              <option value="">No location</option>
              {PANTRY_LOCATIONS.map((pantryLocation) => (
                <option key={pantryLocation} value={pantryLocation}>
                  {pantryLocation}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClasses} htmlFor="pantry-item-expires-on">
              Expiration date <span className={optionalClasses}>(optional)</span>
            </label>
            <input
              className={inputClasses}
              id="pantry-item-expires-on"
              name="expiresOn"
              onChange={(event) => updateField(setExpiresOn, event.target.value)}
              type="date"
              value={expiresOn}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-[#e5e1d8] pt-5">
          <button
            className="pantry-button-primary"
            type="submit"
          >
            {isSubmitting
              ? mode === "edit"
                ? "Updating..."
                : "Adding..."
              : mode === "edit"
                ? "Update ingredient"
                : "Add ingredient"}
          </button>
          {mode === "create" ? <button className="pantry-button-secondary" data-add-another="true" type="submit">Save & add another</button> : null}
        </div>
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
    </form>
  );
}
