import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  findUser: vi.fn(),
  createUser: vi.fn(),
  createItems: vi.fn(),
  approveEmail: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (callback: (transaction: unknown) => Promise<unknown>) => callback({
      user: { findUnique: database.findUser, create: database.createUser },
      pantryItem: { createMany: database.createItems },
      approvedEmail: { upsert: database.approveEmail },
    }),
    $disconnect: database.disconnect,
  },
}));

import { assertLocalDatabase, seedPantryItems } from "./seed-pantry-items";

describe("targeted pantry seed", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", "postgresql://pantry@localhost:5433/pantry_test");
    vi.stubEnv("PANTRY_SEED_PASSWORD", "");
    vi.spyOn(console, "log").mockImplementation(() => {});
    database.findUser.mockReset();
    database.createUser.mockReset();
    database.createItems.mockReset();
    database.approveEmail.mockReset();
    database.disconnect.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("uses an existing account and skips matching pantry items", async () => {
    database.findUser.mockResolvedValue({ id: "existing-user" });
    database.createItems.mockResolvedValue({ count: 19 });

    await seedPantryItems(["--email", " Person@Example.com "]);

    expect(database.findUser).toHaveBeenCalledWith({ where: { email: "person@example.com" }, select: { id: true } });
    expect(database.createUser).not.toHaveBeenCalled();
    expect(database.approveEmail).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: "person@example.com" },
    }));
    expect(database.createItems).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true,
      data: expect.arrayContaining([expect.objectContaining({ userId: "existing-user", normalizedName: "eggs" })]),
    }));
    expect(database.disconnect).toHaveBeenCalledOnce();
  });

  it("creates a missing account with a hashed password before seeding", async () => {
    database.findUser.mockResolvedValue(null);
    database.createUser.mockResolvedValue({ id: "new-user" });
    database.createItems.mockResolvedValue({ count: 21 });

    await seedPantryItems(["--email", "new@example.com"]);

    expect(database.createUser).toHaveBeenCalledWith({
      data: { email: "new@example.com", passwordHash: expect.stringMatching(/^scrypt\$[^$]+\$[^$]+$/) },
      select: { id: true },
    });
    expect(database.approveEmail).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: "new@example.com" },
    }));
    expect(database.createItems).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.arrayContaining([expect.objectContaining({ userId: "new-user" })]),
    }));
    expect(database.disconnect).toHaveBeenCalledOnce();
  });

  it("uses PANTRY_SEED_PASSWORD for a new account without printing it", async () => {
    vi.stubEnv("PANTRY_SEED_PASSWORD", "seed-password-from-env");
    database.findUser.mockResolvedValue(null);
    database.createUser.mockResolvedValue({ id: "new-user" });
    database.createItems.mockResolvedValue({ count: 21 });

    await seedPantryItems(["--email", "new@example.com"]);

    const output = vi.mocked(console.log).mock.calls.flat().join("\n");
    expect(output).not.toContain("seed-password-from-env");
    expect(output).toContain("PANTRY_SEED_PASSWORD");
  });

  it("generates a different password for each new account when none is set", async () => {
    database.findUser.mockResolvedValue(null);
    database.createUser.mockResolvedValue({ id: "new-user" });
    database.createItems.mockResolvedValue({ count: 21 });

    await seedPantryItems(["--email", "a@example.com"]);
    await seedPantryItems(["--email", "b@example.com"]);

    const passwords = vi.mocked(console.log).mock.calls.flat()
      .map((line) => /generated password (\S+)\./.exec(String(line))?.[1])
      .filter(Boolean);
    expect(passwords).toHaveLength(2);
    expect(passwords[0]).not.toBe(passwords[1]);
    expect(passwords[0]).not.toBe("1234567890");
  });

  it.each([
    "postgresql://user:secret@ep-example-123.us-east-2.aws.neon.tech/neondb?sslmode=require",
    "postgresql://user@db.example.com:5432/pantry",
    "not a url",
    undefined,
  ])("refuses a database that is not local (%s) before connecting", async (url) => {
    vi.stubEnv("DATABASE_URL", url);
    await expect(seedPantryItems(["--email", "new@example.com"])).rejects.toThrow("only runs against a local database");
    expect(database.findUser).not.toHaveBeenCalled();
    expect(database.createUser).not.toHaveBeenCalled();
  });

  it.each([
    "postgresql://pantry@localhost:5433/pantry",
    "postgres://pantry@127.0.0.1/pantry",
    "postgres://pantry@[::1]:5432/pantry",
    "postgres://pantry@db.localhost/pantry",
  ])("accepts a local database (%s)", (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });

  it("rejects a missing target before connecting to the database", async () => {
    await expect(seedPantryItems([])).rejects.toThrow("Usage:");
    expect(database.findUser).not.toHaveBeenCalled();
  });
});
