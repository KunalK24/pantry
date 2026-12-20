"use client";

import { useEffect, useState } from "react";

import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";
import type { PantryItemForGroceryList } from "@/lib/grocery-list";

type PantryResponse = { items: PantryItemForGroceryList[] };

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isPantryResponse(value: unknown): value is PantryResponse {
  return typeof value === "object" && value !== null &&
    "items" in value && Array.isArray(value.items) &&
    value.items.every((item) =>
      typeof item === "object" && item !== null &&
      "id" in item && typeof item.id === "string" &&
      "name" in item && typeof item.name === "string" &&
      "quantity" in item && isNullableString(item.quantity) &&
      "unit" in item && isNullableString(item.unit),
    );
}

export function usePantryAvailability(enabled = true) {
  const [items, setItems] = useState<PantryItemForGroceryList[] | null>(
    () => peekClientCache("/api/pantry-items", isPantryResponse)?.items ?? null,
  );
  const [error, setError] = useState(false);
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();

    async function load() {
      try {
        const response = await clientFetch("/api/pantry-items", { signal: controller.signal });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok || !isPantryResponse(payload)) {
          throw new Error("Unable to load pantry availability.");
        }
        setItems(payload.items);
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
  }, [enabled, requestNumber]);

  function retry() {
    invalidateClientCache(["/api/pantry-items"]);
    setError(false);
    setRequestNumber((current) => current + 1);
  }

  return { items, error, retry };
}
