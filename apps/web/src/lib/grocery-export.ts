import { groceryChecklistMarkdown, type GroceryItem } from "@pantry/shared/grocery";

/** Shares the checklist, or downloads it. Returns what to do next when it was downloaded. */
export async function exportGroceryChecklist(name: string, items: GroceryItem[]): Promise<string | null> {
  const file = new File([groceryChecklistMarkdown(name, items)], "Pantry Grocery List.md", { type: "text/plain" });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return null;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return /iPhone/i.test(navigator.userAgent)
    ? "Checklist downloaded. In Files, touch and hold the Markdown file, then choose Share → Notes."
    : /Macintosh/i.test(navigator.userAgent)
      ? "Checklist downloaded. In Notes, choose File → Import Markdown and select this file."
      : "Checklist downloaded. Import the Markdown file into Notes on an Apple device.";
}
