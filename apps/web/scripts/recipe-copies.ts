import type { connectToDatabase } from "./access-database";

type Database = Awaited<ReturnType<typeof connectToDatabase>>["prisma"];
export type Copy = { id: string; userId: string };

/** Copies other people saved of one recipe, or of anything one person shared, then copies of those copies. */
export async function findCopies(prisma: Database, source: { savedFromRecipeId: string } | { savedFromUserId: string }) {
  const copies = new Map<string, Copy>();
  let found = await prisma.recipe.findMany({ where: source, select: { id: true, userId: true } });
  while (found.length > 0) {
    const added = found.filter(({ id }) => !copies.has(id));
    added.forEach((copy) => copies.set(copy.id, copy));
    found = added.length === 0 ? [] : await prisma.recipe.findMany({
      where: { savedFromRecipeId: { in: added.map(({ id }) => id) } },
      select: { id: true, userId: true },
    });
  }
  return [...copies.values()];
}

/** Everyone else's copies of what this person shared. Their own recipes stay, as a record. */
export async function findCopiesFrom(prisma: Database, personId: string) {
  return (await findCopies(prisma, { savedFromUserId: personId })).filter(({ userId }) => userId !== personId);
}
