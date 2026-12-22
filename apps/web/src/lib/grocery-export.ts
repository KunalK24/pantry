import { groceryShareText, type GroceryItem } from "@pantry/shared/grocery";

/**
 * Opens the share sheet with what is left to buy as plain text, or copies it where the browser cannot share.
 * Returns a message to show when it was copied.
 */
export async function shareGroceryList(name: string, items: GroceryItem[]): Promise<string | null> {
  const text = groceryShareText(name, items);
  if (typeof navigator.share === "function") {
    await navigator.share({ title: name, text });
    return null;
  }
  await navigator.clipboard.writeText(text);
  return "List copied. Paste it into Notes, a message or an email.";
}
