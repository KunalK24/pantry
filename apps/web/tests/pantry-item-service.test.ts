import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createPantryItemMock,
  deletePantryItemMock,
  findManyPantryItemsMock,
  findPantryItemByIdMock,
  updatePantryItemMock,
} = vi.hoisted(() => ({
  createPantryItemMock: vi.fn(),
  deletePantryItemMock: vi.fn(),
  findManyPantryItemsMock: vi.fn(),
  findPantryItemByIdMock: vi.fn(),
  updatePantryItemMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    pantryItem: {
      create: createPantryItemMock,
      delete: deletePantryItemMock,
      findMany: findManyPantryItemsMock,
      findUnique: findPantryItemByIdMock,
      update: updatePantryItemMock,
    },
  },
}));

import { Prisma } from "@/generated/prisma/client";
import { pantryItemInputSchema } from "@/schemas/pantry-item";
import {
  createPantryItem,
  deletePantryItem,
  getPantryItemById,
  listPantryItems,
  PantryItemNotFoundError,
  updatePantryItem,
} from "@/services/pantry-item-service";

const pantryItemSelect = {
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
};

const pantryItemId = "cm12345678901234567890123";
const userId = "cm22345678901234567890123";
const pantryItem = {
  id: pantryItemId,
  name: "Olive Oil",
  normalizedName: "olive oil",
  quantity: "1/2",
  unit: "bottle",
  brand: null,
  modifiers: [],
  packageQuantity: null,
  packageUnit: null,
  location: null,
  expiresOn: null,
  createdAt: new Date("2026-09-28T12:00:00.000Z"),
  updatedAt: new Date("2026-09-28T12:00:00.000Z"),
};

function knownPrismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("Database operation failed", {
    code,
    clientVersion: "7.10.0",
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("pantry item validation and normalization", () => {
  it("normalizes display whitespace and strips unknown fields", () => {
    expect(
      pantryItemInputSchema.parse({
        name: "  Olive\t  Oil\n",
        quantity: "  1/2  ",
        unit: " bottle ",
        normalizedName: "client-controlled",
      }),
    ).toEqual({
      name: "Olive Oil",
      quantity: "1/2",
      unit: "bottle",
    });
  });

  it("normalizes blank optional fields to undefined", () => {
    expect(
      pantryItemInputSchema.parse({
        name: "Salt",
        quantity: "   ",
        unit: "",
      }),
    ).toEqual({
      name: "Salt",
      quantity: undefined,
      unit: undefined,
    });
  });

  it("accepts the supported locations and real calendar dates", () => {
    expect(pantryItemInputSchema.parse({
      name: "Milk",
      location: "Fridge",
      expiresOn: "2028-02-29",
    })).toMatchObject({ location: "Fridge", expiresOn: "2028-02-29" });

    for (const location of ["Pantry", "Cupboard", "Freezer", "Spice Cabinet"]) {
      expect(pantryItemInputSchema.safeParse({ name: "Milk", location }).success).toBe(true);
    }
  });

  it.each(["2027-02-29", "2026-04-31", "2026-13-01", "2026-1-01", "tomorrow"])(
    "rejects an invalid expiration date: %s",
    (expiresOn) => {
      expect(pantryItemInputSchema.safeParse({ name: "Milk", expiresOn }).success).toBe(false);
    },
  );

  it("accepts custom locations but rejects blank ones", () => {
    expect(pantryItemInputSchema.parse({ name: "Milk", location: "Garage" }).location).toBe("Garage");
    expect(pantryItemInputSchema.safeParse({ name: "Milk", location: "  " }).success).toBe(false);
  });
});

describe("listPantryItems", () => {
  it("displays existing lowercase names and decimal amounts consistently", async () => {
    findManyPantryItemsMock.mockResolvedValue([{ ...pantryItem, name: "OLIVE OIL", quantity: "1.25" }]);

    await expect(listPantryItems(userId)).resolves.toMatchObject([
      { name: "Olive Oil", quantity: "1 1/4" },
    ]);
  });

  it("returns date-only expiration values", async () => {
    findManyPantryItemsMock.mockResolvedValue([{
      ...pantryItem,
      expiresOn: new Date("2026-11-03T00:00:00.000Z"),
    }]);

    await expect(listPantryItems(userId)).resolves.toEqual([{
      ...pantryItem,
      expiresOn: "2026-11-03",
    }]);
  });

  it("returns public fields ordered by normalized name", async () => {
    findManyPantryItemsMock.mockResolvedValue([pantryItem]);

    await expect(listPantryItems(userId)).resolves.toEqual([pantryItem]);
    expect(findManyPantryItemsMock).toHaveBeenCalledWith({
      where: {
        userId,
      },
      orderBy: {
        normalizedName: "asc",
      },
      select: pantryItemSelect,
    });
  });
});

describe("createPantryItem", () => {
  it("stores title case names and fractional amounts", async () => {
    createPantryItemMock.mockResolvedValue({ ...pantryItem, name: "OLIVE OIL", quantity: "0.5" });

    await expect(createPantryItem(userId, { name: "olive oil", quantity: "0.5" }))
      .resolves.toMatchObject({ name: "Olive Oil", quantity: "1/2" });
    expect(createPantryItemMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: "Olive Oil", quantity: "1/2" }),
    }));
  });

  it("stores a date without a timezone shift and returns a date-only string", async () => {
    createPantryItemMock.mockResolvedValue({
      ...pantryItem,
      location: "Fridge",
      expiresOn: new Date("2026-11-03T00:00:00.000Z"),
    });

    await expect(createPantryItem(userId, {
      name: "Milk",
      location: "Fridge",
      expiresOn: "2026-11-03",
    })).resolves.toMatchObject({ location: "Fridge", expiresOn: "2026-11-03" });

    expect(createPantryItemMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        location: "Fridge",
        expiresOn: new Date("2026-11-03T00:00:00.000Z"),
      }),
    }));
  });

  it("creates an item with a normalized name and textual quantity", async () => {
    createPantryItemMock.mockResolvedValue(pantryItem);

    await expect(
      createPantryItem(userId, {
        name: "Olive Oil",
        quantity: "1/2",
        unit: "bottle",
        brand: null,
        modifiers: [],
        packageQuantity: null,
        packageUnit: null,
      }),
    ).resolves.toEqual(pantryItem);

    expect(createPantryItemMock).toHaveBeenCalledWith({
      data: {
        userId,
        name: "Olive Oil",
        normalizedName: "olive oil",
        quantity: "1/2",
        unit: "bottle",
        brand: null,
        modifiers: [],
        packageQuantity: null,
        packageUnit: null,
        location: null,
        expiresOn: null,
      },
      select: pantryItemSelect,
    });
  });

  it("persists omitted optional fields as null", async () => {
    createPantryItemMock.mockResolvedValue({
      ...pantryItem,
      quantity: null,
      unit: null,
    });

    await createPantryItem(userId, { name: "Salt" });

    expect(createPantryItemMock).toHaveBeenCalledWith({
      data: {
        userId,
        name: "Salt",
        normalizedName: "salt",
        quantity: null,
        unit: null,
        brand: null,
        modifiers: [],
        packageQuantity: null,
        packageUnit: null,
        location: null,
        expiresOn: null,
      },
      select: pantryItemSelect,
    });
  });

  it("capitalizes the display name while storing the canonical match", async () => {
    createPantryItemMock.mockResolvedValue({
      ...pantryItem,
      name: "scallions",
    });

    await createPantryItem(userId, {
      name: "scallions",
      quantity: "2",
      unit: "bunches",
    });

    expect(createPantryItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          userId,
          name: "Scallions",
          normalizedName: "green onion",
          quantity: "2",
          unit: "bunches",
          brand: null,
          modifiers: [],
          packageQuantity: null,
          packageUnit: null,
          location: null,
          expiresOn: null,
        },
      }),
    );
  });

  it("does not reinterpret an unrelated uniqueness failure as a name conflict", async () => {
    const error = knownPrismaError("P2002");
    createPantryItemMock.mockRejectedValue(error);

    await expect(
      createPantryItem(userId, { name: "Olive Oil" }),
    ).rejects.toBe(error);
  });

  it("propagates unrelated create failures unchanged", async () => {
    const error = knownPrismaError("P2003");
    createPantryItemMock.mockRejectedValue(error);

    await expect(createPantryItem(userId, { name: "Olive Oil" })).rejects.toBe(
      error,
    );
  });

  it("does not translate a create P2025 into a not-found domain error", async () => {
    const error = knownPrismaError("P2025");
    createPantryItemMock.mockRejectedValue(error);

    await expect(createPantryItem(userId, { name: "Olive Oil" })).rejects.toBe(
      error,
    );
  });
});

describe("getPantryItemById", () => {
  it("returns a pantry item with its parsed fields", async () => {
    findPantryItemByIdMock.mockResolvedValue(pantryItem);

    await expect(getPantryItemById(userId, pantryItemId)).resolves.toEqual(
      pantryItem,
    );
    expect(findPantryItemByIdMock).toHaveBeenCalledWith({
      where: {
        id: pantryItemId,
        userId,
      },
      select: pantryItemSelect,
    });
  });

  it("throws a domain error when the item does not exist", async () => {
    findPantryItemByIdMock.mockResolvedValue(null);

    await expect(
      getPantryItemById(userId, pantryItemId),
    ).rejects.toBeInstanceOf(PantryItemNotFoundError);
  });
});

describe("updatePantryItem", () => {
  it("stores an updated expiration date", async () => {
    updatePantryItemMock.mockResolvedValue({
      ...pantryItem,
      expiresOn: new Date("2026-11-05T00:00:00.000Z"),
    });

    await expect(updatePantryItem(userId, pantryItemId, {
      name: "Olive Oil",
      expiresOn: "2026-11-05",
    })).resolves.toMatchObject({ expiresOn: "2026-11-05" });

    expect(updatePantryItemMock).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        expiresOn: new Date("2026-11-05T00:00:00.000Z"),
      }),
    }));
  });

  it("clears metadata explicitly and preserves it when omitted", async () => {
    updatePantryItemMock.mockResolvedValue({ ...pantryItem });
    await updatePantryItem(userId, pantryItemId, {
      name: "Olive Oil",
      location: null,
      expiresOn: null,
    });
    expect(updatePantryItemMock).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ location: null, expiresOn: null }),
    }));

    await updatePantryItem(userId, pantryItemId, { name: "Olive Oil" });
    expect(updatePantryItemMock.mock.lastCall?.[0].data).not.toHaveProperty("location");
    expect(updatePantryItemMock.mock.lastCall?.[0].data).not.toHaveProperty("expiresOn");
  });

  it("updates every editable field and its normalized name", async () => {
    const updatedItem = {
      ...pantryItem,
      name: "Extra Virgin Olive Oil",
      quantity: "one large",
      unit: "bottle",
    };
    updatePantryItemMock.mockResolvedValue(updatedItem);

    await expect(
      updatePantryItem(userId, pantryItemId, {
        name: "Extra Virgin Olive Oil",
        quantity: "one large",
        unit: "bottle",
        brand: null,
        modifiers: [],
        packageQuantity: null,
        packageUnit: null,
      }),
    ).resolves.toEqual(updatedItem);

    expect(updatePantryItemMock).toHaveBeenCalledWith({
      where: {
        id: pantryItemId,
        userId,
      },
      data: {
        name: "Extra Virgin Olive Oil",
        normalizedName: "extra virgin olive oil",
        quantity: "one large",
        unit: "bottle",
        brand: null,
        modifiers: [],
        packageQuantity: null,
        packageUnit: null,
      },
      select: pantryItemSelect,
    });
  });

  it("clears optional fields with null values", async () => {
    updatePantryItemMock.mockResolvedValue({
      ...pantryItem,
      quantity: null,
      unit: null,
    });

    await updatePantryItem(userId, pantryItemId, { name: "Olive Oil" });

    expect(updatePantryItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          quantity: null,
          unit: null,
        }),
      }),
    );
  });

  it("updates an alias to its canonical name while preserving display text", async () => {
    updatePantryItemMock.mockResolvedValue({ ...pantryItem, name: "Scallion" });

    await updatePantryItem(userId, pantryItemId, { name: "Scallion" });

    expect(updatePantryItemMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: "Scallion",
          normalizedName: "green onion",
        }),
      }),
    );
  });

  it("translates a missing-record race to a not-found error", async () => {
    updatePantryItemMock.mockRejectedValue(knownPrismaError("P2025"));

    await expect(
      updatePantryItem(userId, pantryItemId, { name: "Olive Oil" }),
    ).rejects.toBeInstanceOf(PantryItemNotFoundError);
  });

  it("does not reinterpret an unrelated uniqueness failure on update", async () => {
    const error = knownPrismaError("P2002");
    updatePantryItemMock.mockRejectedValue(error);

    await expect(
      updatePantryItem(userId, pantryItemId, { name: "Avocado Oil" }),
    ).rejects.toBe(error);
  });

  it("propagates unrelated update failures unchanged", async () => {
    const error = new Error("connection closed");
    updatePantryItemMock.mockRejectedValue(error);

    await expect(
      updatePantryItem(userId, pantryItemId, { name: "Olive Oil" }),
    ).rejects.toBe(error);
  });
});

describe("deletePantryItem", () => {
  it("deletes and returns the pantry item by ID", async () => {
    deletePantryItemMock.mockResolvedValue(pantryItem);

    const deletedItem = await deletePantryItem(userId, pantryItemId);

    expect(deletedItem).toEqual(pantryItem);
    expect(deletedItem).toHaveProperty("normalizedName", "olive oil");
    expect(deletePantryItemMock).toHaveBeenCalledOnce();
    expect(deletePantryItemMock).toHaveBeenCalledWith({
      where: {
        id: pantryItemId,
        userId,
      },
      select: pantryItemSelect,
    });
  });

  it("translates a missing-record deletion to a not-found error", async () => {
    deletePantryItemMock.mockRejectedValue(knownPrismaError("P2025"));

    await expect(deletePantryItem(userId, pantryItemId)).rejects.toBeInstanceOf(
      PantryItemNotFoundError,
    );
  });

  it("propagates unrelated deletion failures unchanged", async () => {
    const error = new Error("connection closed");
    deletePantryItemMock.mockRejectedValue(error);

    await expect(deletePantryItem(userId, pantryItemId)).rejects.toBe(error);
  });
});
