import { MAX_STAPLES, type StaplesResponse } from "@pantry/shared/staples";

import { assertContentAllowed } from "@/lib/content-filter";
import { identifyIngredient } from "@/lib/ingredient-identity";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

/** Suggested, never added for anyone. Matching is exact, so each kind of salt and oil is its own choice. */
const SUGGESTED_STAPLES = [
  "Salt", "Kosher Salt", "Sea Salt", "Black Pepper", "Olive Oil", "Extra Virgin Olive Oil", "Vegetable Oil",
].map((name) => ({ name, normalizedName: identifyIngredient(name).normalizedName }));

export class StapleLimitError extends Error {
  constructor() {
    super("Staple limit reached");
    this.name = "StapleLimitError";
  }
}

export async function listStaples(userId: string): Promise<StaplesResponse> {
  const staples = await prisma.staple.findMany({
    where: { userId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, normalizedName: true },
  });
  const added = new Set(staples.map(({ normalizedName }) => normalizedName));
  return {
    staples: staples.map(({ id, name }) => ({ id, name })),
    suggestions: SUGGESTED_STAPLES.filter(({ normalizedName }) => !added.has(normalizedName)).map(({ name }) => name),
  };
}

/** The ingredients to count as on hand. Recipes, plans and lists must still load without them. */
export async function getStapleNames(userId: string): Promise<ReadonlySet<string>> {
  try {
    const staples = await prisma.staple.findMany({ where: { userId }, select: { normalizedName: true } });
    return new Set(staples.map(({ normalizedName }) => normalizedName));
  } catch (error) {
    logger.error("staples.load_failed", error);
    return new Set();
  }
}

/** Reads "salt and pepper" as two staples. Other names with "and", such as "half and half", stay whole. */
function readStaples(name: string) {
  const identify = (text: string) => {
    const { displayName, normalizedName } = identifyIngredient(text);
    return { name: displayName, normalizedName };
  };
  const parts = name.split(/\s*(?:,|&|\band\b)\s*/iu).filter(Boolean).map(identify);
  const areCommon = parts.every((part) => SUGGESTED_STAPLES.some(({ normalizedName }) => normalizedName === part.normalizedName));
  return parts.length > 1 && areCommon ? parts : [identify(name)];
}

/** Adding a staple twice changes nothing. */
export async function addStaple(userId: string, name: string): Promise<StaplesResponse> {
  await assertContentAllowed([{ kind: "food", text: name }]);
  if (await prisma.staple.count({ where: { userId } }) >= MAX_STAPLES) {
    throw new StapleLimitError();
  }
  await prisma.staple.createMany({
    data: readStaples(name).map((staple) => ({ userId, ...staple })),
    skipDuplicates: true,
  });
  return listStaples(userId);
}

/** Removing a staple that is already gone is not an error. */
export async function removeStaple(userId: string, id: string): Promise<StaplesResponse> {
  await prisma.staple.deleteMany({ where: { id, userId } });
  return listStaples(userId);
}
