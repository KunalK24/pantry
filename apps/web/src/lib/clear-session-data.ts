import { setClientCacheUser } from "@/lib/client-cache";

/** Removes the signed-out person's cached data and import drafts from this browser. */
export async function clearSessionData() {
  setClientCacheUser(null);
  try {
    const { clearRecipeImportDraftMemory } = await import("@/components/ImportRecipeDialog");
    clearRecipeImportDraftMemory();
  } catch {
    // Navigation still completes if the import dialog module cannot load.
  }
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith("pantry.recipe-import.draft.")) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // The in-memory cache is still cleared when storage is unavailable.
  }
}
