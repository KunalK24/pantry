import { prisma } from "@/lib/prisma";

const MAX_NAMES = 1000;

/** What is in someone's pantry now, to mark and add to the ingredient bank's suggestions. The newest come first. */
export async function listPantryNames(userId: string): Promise<string[]> {
  const items = await prisma.pantryItem.findMany({
    where: { userId }, orderBy: { updatedAt: "desc" }, take: MAX_NAMES, select: { name: true },
  });
  return [...new Set(items.map(({ name }) => name))];
}
