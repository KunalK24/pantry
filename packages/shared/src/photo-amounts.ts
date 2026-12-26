/** What the photo showed for one item: its name, and an amount when one was visible. */
export type PhotoItem = { name: string; quantity?: string; unit?: string };
export type PhotoAmount = { lineKey: string; quantity: string; unit: string };

function words(name: string): string[] {
  return name.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean)
    // Plurals match their singular: "Avocados" and "Avocado", "Tomatoes" and "Tomato", "Berries" and "Berry".
    .map((word) => word.length > 3 && word.endsWith("ies") ? `${word.slice(0, -3)}y`
      : word.length > 4 && word.endsWith("oes") ? word.slice(0, -2)
        : word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);
}

/**
 * How well a photo name fits an item on the trip: every word of the item's name must appear,
 * since photos add brands and wording ("Hass Avocados" for "Avocado"). Fewer extra words fit better.
 */
function fit(itemName: string, photoName: string): number {
  const item = words(itemName);
  const photo = new Set(words(photoName));
  if (!item.length || !item.every((word) => photo.has(word))) return 0;
  return item.length / photo.size;
}

/**
 * Pairs what a photo of the groceries showed with the items bought on this trip. Each photo item
 * fills one trip item, best fit first, and only when it showed an amount. Unpaired photo items
 * are returned by name so the shopper knows what was not used.
 */
export function matchPhotoAmounts(items: { lineKey: string; name: string }[], photo: PhotoItem[]) {
  const pairs: { lineKey: string; index: number; score: number }[] = [];
  for (const item of items) {
    photo.forEach((entry, index) => {
      const score = fit(item.name, entry.name);
      if (score > 0) pairs.push({ lineKey: item.lineKey, index, score });
    });
  }
  pairs.sort((left, right) => right.score - left.score);

  const usedItems = new Set<string>();
  const usedPhoto = new Set<number>();
  const amounts: PhotoAmount[] = [];
  for (const pair of pairs) {
    if (usedItems.has(pair.lineKey) || usedPhoto.has(pair.index)) continue;
    usedItems.add(pair.lineKey);
    usedPhoto.add(pair.index);
    const entry = photo[pair.index];
    const quantity = entry.quantity?.trim();
    if (quantity) amounts.push({ lineKey: pair.lineKey, quantity, unit: entry.unit?.trim() ?? "" });
  }

  return {
    amounts,
    /** Trip items the photo showed but gave no amount for. */
    seenWithoutAmount: [...usedItems].filter((lineKey) => !amounts.some((amount) => amount.lineKey === lineKey)),
    notOnTrip: photo.filter((_, index) => !usedPhoto.has(index)).map((entry) => entry.name),
  };
}

function listNames(names: string[]): string {
  if (names.length > 3) return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join("");
}

/** Tells the shopper what the photo filled in, and what it could not. */
export function photoFillNote(items: { lineKey: string; name: string }[], result: ReturnType<typeof matchPhotoAmounts>): string {
  const names = (keys: string[]) => listNames(items.filter((item) => keys.includes(item.lineKey)).map((item) => item.name));
  return [
    result.amounts.length ? `Filled in amounts for ${names(result.amounts.map((amount) => amount.lineKey))}.`
      : "No amounts could be read for items on this trip.",
    result.seenWithoutAmount.length ? `Couldn’t count ${names(result.seenWithoutAmount)}.` : null,
    result.notOnTrip.length ? `Not on this trip: ${listNames(result.notOnTrip)}.` : null,
  ].filter(Boolean).join(" ");
}
