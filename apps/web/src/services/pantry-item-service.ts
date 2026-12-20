import { pantryLocations, type PantryPage } from "@pantry/shared/pantry";

import { Prisma } from "@/generated/prisma/client";
import { addCalendarDays } from "@/lib/calendar-date";
import { parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";
import { formatIngredientQuantity } from "@/lib/grocery-list";
import { takePage } from "@/lib/page-cursor";
import { prisma } from "@/lib/prisma";
import type { PantryPageQuery } from "@/schemas/list-page";
import { type PantryItemInput } from "@/schemas/pantry-item";

const pantryItemPublicSelect = {
  id: true,
  name: true,
  normalizedName: true,
  quantity: true,
  unit: true,
  brand: true,
  modifiers: true,
  packageQuantity: true,
  packageUnit: true,
  location: true,
  expiresOn: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class PantryItemConflictError extends Error {
  constructor(name: string) {
    super(`A pantry item named ${name} already exists`);
    this.name = "PantryItemConflictError";
  }
}

export class PantryItemNotFoundError extends Error {
  constructor(id: string) {
    super(`Pantry item ${id} was not found`);
    this.name = "PantryItemNotFoundError";
  }
}

function pantryItemData(input: PantryItemInput) {
  const parsed = parseIngredientDetails(input.name, input);
  return {
    name: titleCaseIngredientName(input.name),
    normalizedName: parsed.normalizedName,
    quantity: formatIngredientQuantity(parsed.quantity),
    unit: parsed.unit,
    brand: parsed.brand,
    modifiers: parsed.modifiers,
    packageQuantity: parsed.packageQuantity,
    packageUnit: parsed.packageUnit,
    ...(input.location !== undefined ? { location: input.location } : {}),
    ...(input.expiresOn !== undefined
      ? { expiresOn: input.expiresOn ? new Date(`${input.expiresOn}T00:00:00.000Z`) : null }
      : {}),
  };
}

type PantryItemRecord = {
  id: string;
  name: string;
  normalizedName: string;
  quantity: string | null;
  unit: string | null;
  brand: string | null;
  modifiers: string[];
  packageQuantity: string | null;
  packageUnit: string | null;
  location: string | null;
  expiresOn: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function serializePantryItem(item: PantryItemRecord) {
  return {
    ...item,
    name: titleCaseIngredientName(item.name),
    quantity: formatIngredientQuantity(item.quantity),
    expiresOn: item.expiresOn?.toISOString().slice(0, 10) ?? null,
  };
}

function isKnownPrismaError(error: unknown, code: string) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

export async function listPantryItems(userId: string) {
  const items = await prisma.pantryItem.findMany({
    where: {
      userId,
    },
    orderBy: {
      normalizedName: "asc",
    },
    select: pantryItemPublicSelect,
  });

  return items.map(serializePantryItem);
}

/** The user's pantry items with these ids, in the same shape as the pantry list. */
export async function getPantryItemsByIds(userId: string, ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  const items = await prisma.pantryItem.findMany({
    where: { userId, id: { in: ids } },
    select: pantryItemPublicSelect,
  });
  return items.map(serializePantryItem);
}

const EXPIRING_DAYS = 3;

function locationRank(location: string | null) {
  const index = pantryLocations.findIndex((known) => known === location);
  return index >= 0 ? index : location ? pantryLocations.length : pantryLocations.length + 1;
}

/** One page of the pantry, grouped by location, with counts for the whole pantry. */
export async function listPantryPage(userId: string, query: PantryPageQuery): Promise<PantryPage> {
  // The small sort fields of every item give the order and the counts in one read.
  const rows = await prisma.pantryItem.findMany({
    where: { userId },
    select: { id: true, name: true, brand: true, normalizedName: true, location: true, expiresOn: true },
  });
  const lastSoonDate = addCalendarDays(query.today, EXPIRING_DAYS);
  const expiryOf = (expiresOn: Date | null) => {
    const date = expiresOn?.toISOString().slice(0, 10);
    return !date || date > lastSoonDate ? null : date < query.today ? "expired" : "soon";
  };
  const counts: PantryPage["counts"] = { total: rows.length, expired: 0, expiringSoon: 0, byLocation: {} };
  for (const { location, expiresOn } of rows) {
    const expiry = expiryOf(expiresOn);
    if (expiry === "expired") {
      counts.expired += 1;
    } else if (expiry === "soon") {
      counts.expiringSoon += 1;
    }
    if (location) {
      counts.byLocation[location] = (counts.byLocation[location] ?? 0) + 1;
    }
  }

  const search = query.q?.toLocaleLowerCase();
  const matches = rows.filter((row) =>
    (!search || row.name.toLocaleLowerCase().includes(search) || row.brand?.toLocaleLowerCase().includes(search)) &&
    (!query.location || row.location === query.location) &&
    (!query.expiry || expiryOf(row.expiresOn) === query.expiry));
  const matchesByLocation: Record<string, number> = {};
  for (const { location } of matches) {
    matchesByLocation[location ?? ""] = (matchesByLocation[location ?? ""] ?? 0) + 1;
  }
  const page = takePage(matches, (row) =>
    [locationRank(row.location), row.location ?? "", row.normalizedName, row.id], query);
  const items = await prisma.pantryItem.findMany({
    where: { userId, id: { in: page.rows.map(({ id }) => id) } },
    select: pantryItemPublicSelect,
  });
  const itemById = new Map(items.map((item) => [item.id, item]));
  return {
    items: page.rows.flatMap(({ id }) => {
      const item = itemById.get(id);
      return item ? [{ ...serializePantryItem(item), updatedAt: item.updatedAt.toISOString() }] : [];
    }),
    nextCursor: page.nextCursor,
    counts,
    matchesByLocation,
  };
}

export async function createPantryItem(userId: string, input: PantryItemInput) {
  const item = await prisma.pantryItem.create({
    data: {
      userId,
      ...pantryItemData(input),
      location: input.location ?? null,
      expiresOn: input.expiresOn ? new Date(`${input.expiresOn}T00:00:00.000Z`) : null,
    },
    select: pantryItemPublicSelect,
  });

  return serializePantryItem(item);
}

export async function getPantryItemById(userId: string, id: string) {
  const item = await prisma.pantryItem.findUnique({
    where: {
      id,
      userId,
    },
    select: pantryItemPublicSelect,
  });

  if (!item) {
    throw new PantryItemNotFoundError(id);
  }

  return serializePantryItem(item);
}

export async function updatePantryItem(
  userId: string,
  id: string,
  input: PantryItemInput,
) {
  try {
    const item = await prisma.pantryItem.update({
      where: {
        id,
        userId,
      },
      data: pantryItemData(input),
      select: pantryItemPublicSelect,
    });

    return serializePantryItem(item);
  } catch (error) {
    if (isKnownPrismaError(error, "P2025")) {
      throw new PantryItemNotFoundError(id);
    }

    throw error;
  }
}

export async function deletePantryItem(userId: string, id: string) {
  try {
    const item = await prisma.pantryItem.delete({
      where: {
        id,
        userId,
      },
      select: pantryItemPublicSelect,
    });

    return serializePantryItem(item);
  } catch (error) {
    if (isKnownPrismaError(error, "P2025")) {
      throw new PantryItemNotFoundError(id);
    }

    throw error;
  }
}
