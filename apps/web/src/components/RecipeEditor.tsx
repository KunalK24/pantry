"use client";

import { clientFetch, invalidateClientCache } from "@/lib/client-cache";

import Link from "next/link";
import { useEffect, useState } from "react";
import RecipeForm, { type RecipeFormValues } from "@/components/RecipeForm";

type RecipeResponse = Omit<RecipeFormValues, "instructions" | "ingredients"> & {
  id: string;
  instructions: string[];
  ingredients: Array<{
    name: string;
    quantity: string | null;
    unit: string | null;
    brand?: string | null;
    modifiers?: string[];
    packageQuantity?: string | null;
    packageUnit?: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
  imageUrl: string | null;
};

function isRecipeIngredient(value: unknown) {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    "quantity" in value &&
    (typeof value.quantity === "string" || value.quantity === null) &&
    "unit" in value &&
    (typeof value.unit === "string" || value.unit === null) &&
    (!("brand" in value) || typeof value.brand === "string" || value.brand === null) &&
    (!("modifiers" in value) || (Array.isArray(value.modifiers) && value.modifiers.every((modifier) => typeof modifier === "string"))) &&
    (!("packageQuantity" in value) || typeof value.packageQuantity === "string" || value.packageQuantity === null) &&
    (!("packageUnit" in value) || typeof value.packageUnit === "string" || value.packageUnit === null)
  );
}

function isRecipeResponse(payload: unknown): payload is RecipeResponse {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "id" in payload &&
    typeof payload.id === "string" &&
    "name" in payload &&
    typeof payload.name === "string" &&
    "instructions" in payload &&
    Array.isArray(payload.instructions) &&
    payload.instructions.every((step) => typeof step === "string") &&
    "ingredients" in payload &&
    Array.isArray(payload.ingredients) &&
    payload.ingredients.every(isRecipeIngredient) &&
    "imageUrl" in payload &&
    (typeof payload.imageUrl === "string" || payload.imageUrl === null) &&
    "mealType" in payload &&
    (payload.mealType === null || ["breakfast", "lunch", "dinner", "snack", "dessert"].includes(payload.mealType as string)) &&
    "timeMinutes" in payload &&
    (payload.timeMinutes === null || (typeof payload.timeMinutes === "number" && Number.isSafeInteger(payload.timeMinutes) && payload.timeMinutes > 0)) &&
    "servings" in payload &&
    (payload.servings === null || (typeof payload.servings === "number" && Number.isSafeInteger(payload.servings) && payload.servings >= 1 && payload.servings <= 10_000))
  );
}

function responseErrorMessage(payload: unknown, status: number) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  return status === 404
    ? "Recipe not found."
    : "Unable to load this recipe. Please try again.";
}

export default function RecipeEditor({ recipeId }: { recipeId: string }) {
  const [recipe, setRecipe] = useState<RecipeFormValues | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    clientFetch(`/api/recipes/${recipeId}`, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(responseErrorMessage(payload, response.status));
        }

        if (!isRecipeResponse(payload)) {
          throw new Error("Unable to load this recipe. Please try again.");
        }

        setRecipe({
          name: payload.name,
          description: payload.description ?? "",
          instructions: payload.instructions,
          mealType: payload.mealType ?? null,
          timeMinutes: payload.timeMinutes ?? null,
          servings: payload.servings,
          ingredients: payload.ingredients.map((ingredient) => ({
            name: ingredient.name,
            quantity: ingredient.quantity ?? "",
            unit: ingredient.unit ?? "",
            brand: ingredient.brand ?? null,
            modifiers: ingredient.modifiers ?? [],
            packageQuantity: ingredient.packageQuantity ?? null,
            packageUnit: ingredient.packageUnit ?? null,
          })),
        });
        setImageUrl(payload.imageUrl);
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }

        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load this recipe. Please try again.",
        );
      });

    return () => controller.abort();
  }, [recipeId, requestNumber]);

  function retry() {
    setError(null);
    invalidateClientCache(["/api/recipes/"]);
    setRequestNumber((current) => current + 1);
  }

  if (error) {
    return (
      <div className="space-y-4" role="alert">
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {error}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            className="pantry-button-secondary"
            onClick={retry}
            type="button"
          >
            Try again
          </button>
          <Link
            className="rounded-lg px-3 py-2 text-sm font-bold text-[#35644f] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
            href="/recipes"
          >
            Back to recipe library
          </Link>
        </div>
      </div>
    );
  }

  if (!recipe) {
    return (
      <p className="pantry-loading" role="status">
        Loading recipe...
      </p>
    );
  }

  return <RecipeForm initialValues={recipe} initialImageUrl={imageUrl} mode="edit" recipeId={recipeId} />;
}
