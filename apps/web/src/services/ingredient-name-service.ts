import { titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";

const MAX_NAMES = 300;

/** Names the user already uses, for suggestions while typing a pantry item. */
export async function listIngredientNames(userId: string) {
  const [pantryItems, ingredients] = await Promise.all([
    prisma.pantryItem.findMany({
      where: { userId }, distinct: ["name"], orderBy: { name: "asc" }, take: MAX_NAMES, select: { name: true },
    }),
    prisma.ingredient.findMany({
      where: { recipes: { some: { recipe: { userId, ...notHeld } } } },
      distinct: ["name"], orderBy: { name: "asc" }, take: MAX_NAMES, select: { name: true },
    }),
  ]);
  const names = new Map([...pantryItems, ...ingredients].map(({ name }) => {
    const title = titleCaseIngredientName(name.trim());
    return [title.toLocaleLowerCase(), title];
  }));
  return [...names.values()].filter(Boolean).sort((left, right) => left.localeCompare(right)).slice(0, MAX_NAMES);
}
