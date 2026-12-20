"use client";

import { isIngredientAvailabilityResponse, type IngredientAvailability } from "@pantry/shared/recipe";
import { useEffect, useState } from "react";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";

/** Pantry stock for each ingredient of one recipe. */
export function useRecipeAvailability(recipeId: string) {
  const path = `/api/recipe-recommendations/${recipeId}`;
  const [ingredients, setIngredients] = useState<IngredientAvailability[] | null>(
    () => peekClientCache(path, isIngredientAvailabilityResponse)?.ingredients ?? null,
  );
  const [error, setError] = useState(false);
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await clientFetch(path, { signal: controller.signal });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok || !isIngredientAvailabilityResponse(payload)) {
          throw new Error("Unable to load pantry availability.");
        }
        setIngredients(payload.ingredients);
        setError(false);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(true);
      }
    }

    void load();
    return () => controller.abort();
  }, [path, requestNumber]);

  function retry() {
    invalidateClientCache([path]);
    setError(false);
    setRequestNumber((current) => current + 1);
  }

  return { ingredients, error, retry };
}
