import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  userPhoto: { deleteMany: vi.fn() },
  recipe: { findUnique: vi.fn(), findMany: vi.fn() },
  userSuspension: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
  session: { deleteMany: vi.fn() },
  contentReport: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  recipeHold: { createMany: vi.fn(), deleteMany: vi.fn() },
  reportPhoto: { deleteMany: vi.fn(), findUnique: vi.fn() },
  $transaction: (operations: unknown[]) => Promise.all(operations),
  $disconnect: vi.fn(),
}));
const confirm = vi.hoisted(() => vi.fn());
const deleteRecipe = vi.hoisted(() => vi.fn());
vi.mock("@/services/recipe-service", () => ({ deleteRecipe }));
vi.mock("./access-database", () => ({ connectToDatabase: vi.fn(async () => ({ prisma: db })) }));
vi.mock("./confirm", () => ({ confirm }));

import { runModerate } from "./moderate";
import { servePhoto } from "./show-photo";

const EMAIL = "person@example.com";
let output: string[];

beforeEach(() => {
  output = [];
  vi.spyOn(console, "log").mockImplementation((line: string) => void output.push(line));
  db.user.findUnique.mockResolvedValue({ id: "sam", email: EMAIL, name: "Sam", suspension: null });
  confirm.mockResolvedValue(true);
  db.recipe.findMany.mockResolvedValue([]);
  db.contentReport.findFirst.mockResolvedValue(null);
  db.reportPhoto.deleteMany.mockResolvedValue({ count: 0 });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("moderate command", () => {
  it("suspends for a number of days and signs the person out", async () => {
    await runModerate([EMAIL, "--suspend", "7", "--reason", "Spam"]);
    const { update } = db.userSuspension.upsert.mock.calls[0][0];
    expect(update.reason).toBe("Spam");
    expect((update.until.getTime() - Date.now()) / 86_400_000).toBeCloseTo(7, 2);
    expect(db.session.deleteMany).toHaveBeenCalledWith({ where: { userId: "sam" } });
  });

  it("bans with no end date, by the ID from a report", async () => {
    await runModerate(["sam", "--ban", "--reason", "Hate speech"]);
    expect(db.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "sam" } }));
    expect(db.userSuspension.upsert.mock.calls[0][0].create).toMatchObject({ userId: "sam", until: null, reason: "Hate speech" });
    expect(output.at(-1)).toBe(`${EMAIL} is now banned (Hate speech).`);
  });

  it("changes nothing when not confirmed", async () => {
    confirm.mockResolvedValue(false);
    await runModerate([EMAIL, "--ban", "--reason", "Spam"]);
    expect(db.userSuspension.upsert).not.toHaveBeenCalled();
    expect(db.session.deleteMany).not.toHaveBeenCalled();
  });

  it("lifts a suspension", async () => {
    db.userSuspension.deleteMany.mockResolvedValue({ count: 1 });
    await runModerate([EMAIL, "--lift"]);
    expect(output).toEqual([`${EMAIL} can sign in again.`]);
  });

  it("shows a person's status and reports", async () => {
    db.contentReport.findMany.mockResolvedValue([{ id: "r1", createdAt: new Date("2026-12-30"), reason: "other", details: "Rude", recipeId: null }]);
    db.recipe.findMany.mockResolvedValue([{ id: "soup", name: "Soup", image: { recipeId: "soup" } }]);
    await runModerate([EMAIL]);
    expect(output.join("\n")).toContain("Status: active");
    expect(output.join("\n")).toContain("r1 (open)  person");
    expect(output.join("\n")).toContain("soup  Soup (has a photo)");
  });

  describe("removing content", () => {
    beforeEach(() => {
      db.recipe.findUnique.mockResolvedValue({ id: "soup", userId: "sam", name: "Soup", user: { email: EMAIL } });
      // Ann saved Sam's recipe, and Bo saved Ann's copy.
      db.recipe.findMany.mockImplementation(async ({ where }) => {
        if (where.savedFromUserId === "sam" || where.savedFromRecipeId === "soup") {
          return [{ id: "ann-copy", userId: "ann" }];
        }
        // Sam also saved Ann's copy back, which is his own recipe and stays.
        return where.savedFromRecipeId.in.includes("ann-copy") ? [{ id: "bo-copy", userId: "bo" }, { id: "sam-copy", userId: "sam" }] : [];
      });
    });

    it("deletes other people's copies on a ban, after banning, and keeps the person's own recipes", async () => {
      deleteRecipe.mockImplementationOnce(async () => expect(db.userSuspension.upsert).toHaveBeenCalled());
      await runModerate([EMAIL, "--ban", "--reason", "Hate"]);
      expect(confirm.mock.calls[0][0]).toContain("2 saved copies");
      expect(deleteRecipe.mock.calls).toEqual([["bo", "bo-copy"], ["ann", "ann-copy"]]);
    });

    it("keeps copies on a suspension, or when asked to", async () => {
      await runModerate([EMAIL, "--suspend", "7", "--reason", "Spam"]);
      await runModerate([EMAIL, "--ban", "--keep-copies", "--reason", "Spam"]);
      expect(db.userSuspension.upsert).toHaveBeenCalledTimes(2);
      expect(deleteRecipe).not.toHaveBeenCalled();
    });

    it("deletes a recipe, and says when copies stay behind", async () => {
      await runModerate(["--remove-recipe", "soup"]);
      expect(deleteRecipe.mock.calls).toEqual([["sam", "soup"]]);
      expect(output[0]).toContain("3 saved copies");
    });

    it("deletes every copy when asked, and the original last", async () => {
      await runModerate(["--remove-recipe", "soup", "--with-copies"]);
      expect(deleteRecipe.mock.calls).toEqual([["sam", "sam-copy"], ["bo", "bo-copy"], ["ann", "ann-copy"], ["sam", "soup"]]);
    });

    it("deletes a profile photo", async () => {
      db.userPhoto.deleteMany.mockResolvedValue({ count: 1 });
      await runModerate([EMAIL, "--remove-photo"]);
      expect(db.userPhoto.deleteMany).toHaveBeenCalledWith({ where: { userId: "sam" } });
    });

    it("deletes nothing when not confirmed, and warns about evidence first", async () => {
      confirm.mockResolvedValue(false);
      await runModerate(["--remove-recipe", "soup", "--with-copies"]);
      await runModerate([EMAIL, "--remove-photo"]);
      expect(confirm).toHaveBeenCalledTimes(2);
      expect(confirm.mock.calls.every(([question]) => question.includes("--hold first"))).toBe(true);
      expect(deleteRecipe).not.toHaveBeenCalled();
      expect(db.userPhoto.deleteMany).not.toHaveBeenCalled();
    });

    it("says when there is no such recipe", async () => {
      db.recipe.findUnique.mockResolvedValue(null);
      await expect(runModerate(["--remove-recipe", "nope"])).rejects.toThrow("No recipe found");
    });
  });

  describe("reports", () => {
    const report = {
      id: "r1", createdAt: new Date(), reason: "child-safety", details: "Look\u001b[2J", recipeId: "soup", reportedUserId: "sam",
      snapshot: { personName: "Sam", personEmail: EMAIL, recipe: { name: "Soup", description: null, instructions: ["Boil"], sourceUrl: null, ingredients: ["1 Leek"] } },
      closedAt: null, closingNote: null, heldAt: null, reporter: { email: "bo@example.com" }, photo: { mimeType: "image/png" }, _count: { holds: 0 },
    };
    beforeEach(() => {
      db.contentReport.findUnique.mockResolvedValue(report);
      db.recipe.findUnique.mockResolvedValue(null);
    });

    it("lists urgent reports first", async () => {
      db.contentReport.findMany.mockResolvedValue([{ ...report, id: "spam", reason: "other" }, report]);
      await runModerate(["--reports"]);
      expect(output[0]).toMatch(/^r1 .*URGENT/);
      expect(output[1]).toMatch(/^spam /);
    });

    it("shows a report without letting its text control the terminal", async () => {
      await runModerate(["--report", "r1"]);
      expect(output[0]).toContain("Details: Look[2J");
      expect(output[0]).toContain("- 1 Leek");
    });

    it("asks before opening a child safety photo", async () => {
      db.reportPhoto.findUnique.mockResolvedValue({ data: new Uint8Array([1]), mimeType: "image/png" });
      confirm.mockResolvedValue(false);
      await runModerate(["--report", "r1", "--photo"]);
      expect(output).toEqual(["Not opened."]);
    });

    it("closes a report once", async () => {
      db.contentReport.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      await runModerate(["--close", "r1", "--note", "Removed"]);
      expect(db.contentReport.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: "r1", closedAt: null }, data: { closingNote: "Removed" } });
      await expect(runModerate(["--close", "r1", "--note", "Again"])).rejects.toThrow("already closed");
    });

    it("locks evidence: bans, hides other people's copies and deletes nothing", async () => {
      db.recipe.findMany.mockResolvedValueOnce([{ id: "ann-copy", userId: "ann" }, { id: "sam-copy", userId: "sam" }]);
      await runModerate(["--hold", "r1"]);
      expect(db.contentReport.update.mock.calls[0][0].data.heldAt).toBeInstanceOf(Date);
      expect(db.userSuspension.upsert.mock.calls[0][0].update.until).toBeNull();
      expect(db.recipeHold.createMany.mock.calls[0][0].data).toEqual([{ recipeId: "ann-copy", reportId: "r1" }]);
      expect(deleteRecipe).not.toHaveBeenCalled();
    });

    it.each([
      [[EMAIL, "--lift"]], [[EMAIL, "--suspend", "7", "--reason", "x"]], [[EMAIL, "--ban", "--reason", "x"]], [[EMAIL, "--remove-photo"]], [["--remove-recipe", "soup"]],
    ])("changes nothing that is locked: %j", async (args) => {
      db.contentReport.findFirst.mockResolvedValue({ id: "r1" });
      db.recipe.findUnique.mockResolvedValue({ id: "soup", userId: "sam", name: "Soup", user: { email: EMAIL } });
      await expect(runModerate(args)).rejects.toThrow("locked as evidence");
      expect(db.userSuspension.upsert).not.toHaveBeenCalled();
      expect(db.userSuspension.deleteMany).not.toHaveBeenCalled();
      expect(db.userPhoto.deleteMany).not.toHaveBeenCalled();
      expect(deleteRecipe).not.toHaveBeenCalled();
    });

    it("unlocks evidence only when it was locked", async () => {
      await expect(runModerate(["--release", "r1"])).rejects.toThrow("not locked");
      db.contentReport.findUnique.mockResolvedValue({ ...report, heldAt: new Date() });
      await runModerate(["--release", "r1"]);
      expect(db.recipeHold.deleteMany).toHaveBeenCalledWith({ where: { reportId: "r1" } });
      expect(db.userSuspension.deleteMany).not.toHaveBeenCalled();
    });

    it("serves a photo only at its secret address, and never lets it be stored", async () => {
      const { url, close } = await servePhoto({ data: new Uint8Array([1, 2, 3]), mimeType: "image/png" });
      const photo = await fetch(`${url}photo`);
      expect((await photo.arrayBuffer()).byteLength).toBe(3);
      expect(photo.headers.get("cache-control")).toBe("no-store");
      expect((await fetch(new URL("/photo", url))).status).toBe(404);
      close();
      await expect(fetch(url)).rejects.toThrow();
    });
  });

  it.each([
    [[EMAIL, "--remove-recipe", "soup"]], [["--remove-photo"]], [[EMAIL, "--with-copies"]], [[EMAIL, "--keep-copies"]], [[EMAIL, "--remove-photo", "--lift"]],
    [[EMAIL, "--ban"]], [["--close", "r1"]], [["--reports", "--note", "x"]], [["--reports", "--photo"]], [["--hold", "r1", "--release", "r1"]], [[EMAIL, "--report", "r1"]], [[EMAIL, "--suspend", "7"]], [[EMAIL, "--ban", "--lift", "--reason", "x"]], [["--ban", "--reason", "x"]], [[EMAIL, "--reason", "x"]],
    [[EMAIL, "--suspend", "0", "--reason", "x"]], [[EMAIL, "--suspend", "soon", "--reason", "x"]],
  ])("refuses unclear instructions: %j", async (args) => {
    await expect(runModerate(args)).rejects.toThrow();
    expect(db.userSuspension.upsert).not.toHaveBeenCalled();
  });

  it("says when there is no such account", async () => {
    db.user.findUnique.mockResolvedValue(null);
    await expect(runModerate([EMAIL, "--ban", "--reason", "x"])).rejects.toThrow("No account found");
  });
});
