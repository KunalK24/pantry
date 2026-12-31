import {
  isGroceryItemCheck, isGroceryListResponse, isGroceryListsResponse, isGroceryPreviewResponse,
  type GroceryList, type GroceryPreview,
} from "@pantry/shared/grocery";

import { clientFetch } from "@/lib/client-cache";
import type { GroceryDraft } from "@/lib/grocery-draft-state";

export class GroceryRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "GroceryRequestError";
  }
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

export function isConflict(error: unknown) {
  return error instanceof GroceryRequestError && error.status === 409;
}

/** What the content filter says about a change, ready to show, or null when it failed for another reason. */
export function blockedMessage(error: unknown): string | null {
  return error instanceof GroceryRequestError && error.status === 422 ? error.message : null;
}

async function request<T>(path: string, isValue: (value: unknown) => value is T, init?: RequestInit): Promise<T> {
  const response = await clientFetch(path, init);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !isValue(payload)) {
    const message = typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string"
      ? payload.error : "The grocery list request failed.";
    throw new GroceryRequestError(response.status, message);
  }
  return payload;
}

function send(method: string, body: unknown, signal?: AbortSignal): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal };
}

const listPath = (id: string) => `/api/grocery-lists/${encodeURIComponent(id)}`;

export async function fetchGroceryLists(signal?: AbortSignal) {
  return (await request("/api/grocery-lists", isGroceryListsResponse, { signal })).lists;
}

/** Always reads the saved list from the server, since a stale one cannot be saved again. */
export async function fetchGroceryList(id: string, signal?: AbortSignal) {
  return (await request(listPath(id), isGroceryListResponse, { cache: "no-store", signal })).list;
}

export async function createGroceryList(name: string) {
  return (await request("/api/grocery-lists", isGroceryListResponse, send("POST", { name }))).list;
}

export async function renameGroceryList(id: string, name: string, expectedRevision: number) {
  return (await request(listPath(id), isGroceryListResponse, send("PATCH", { name, expectedRevision }))).list;
}

export async function deleteGroceryList(id: string) {
  const response = await clientFetch(listPath(id), { method: "DELETE" });
  if (!response.ok) {
    throw new GroceryRequestError(response.status, "Unable to delete list");
  }
}

/** Calculates what to buy for a draft. Nothing is saved. */
export function previewGroceryDraft(id: string, draft: GroceryDraft, signal?: AbortSignal): Promise<GroceryPreview> {
  return request(`${listPath(id)}/preview`, isGroceryPreviewResponse, send("POST", {
    recipes: draft.recipes,
    selectedPantryItemIds: draft.pantryItemIds,
    importedWeeklyPlanId: draft.importedWeeklyPlanId,
    items: draft.items,
  }, signal));
}

export async function saveGroceryDraft(id: string, draft: GroceryDraft, expectedRevision: number): Promise<GroceryList> {
  return (await request(listPath(id), isGroceryListResponse, send("PUT", {
    recipes: draft.recipes,
    importedWeeklyPlanId: draft.importedWeeklyPlanId,
    items: draft.items,
    expectedRevision,
  }))).list;
}

/** Without a revision the tick lands on the latest list, which comes back with it. */
export function saveGroceryCheck(id: string, lineKey: string, checked: boolean, expectedRevision?: number) {
  return request(`${listPath(id)}/items/${encodeURIComponent(lineKey)}`, isGroceryItemCheck,
    send("PATCH", { checked, expectedRevision }));
}

export async function transferGroceriesToPantry(id: string, body: { expectedRevision: number; shoppingCycle: number; items: unknown[] }) {
  return (await request(`${listPath(id)}/transfer-to-pantry`, isGroceryListResponse, send("POST", body))).list;
}

export async function startShoppingCycle(id: string, expectedRevision: number) {
  return (await request(`${listPath(id)}/shopping-cycle`, isGroceryListResponse, send("POST", { expectedRevision }))).list;
}
