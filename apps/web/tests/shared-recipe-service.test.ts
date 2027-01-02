import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  $transaction: vi.fn(),
  ingredient: { createMany: vi.fn() },
  pantryItem: { findMany: vi.fn() },
  recipe: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), count: vi.fn() },
  recipeShare: { createMany: vi.fn(), deleteMany: vi.fn() },
  contentReport: { count: vi.fn(), create: vi.fn() },
  reportPhoto: { deleteMany: vi.fn() },
  friendship: { findUnique: vi.fn() },
}));
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/services/email-service", () => ({ sendEmail }));

import { isFriendRecipeDetail, isFriendRecipePage, readInviteToken, recipeSourceName } from "@pantry/shared/friends";
import { emptyIdeas, pantryIdeas, type HomeResponse } from "@pantry/shared/home";
import { toQrCode } from "@pantry/shared/qr";
import { toQR } from "toqr";

import { Prisma } from "@/generated/prisma/client";
import { reportSchema } from "@/schemas/friends";
import { sharedWith } from "@/services/friend-service";
import { sendReport } from "@/services/report-service";
import { getFriendRecipe, listFriendRecipes, listUnsavedFriendRecipes, saveFriendRecipe, shareRecipes } from "@/services/shared-recipe-service";

const me = "me";
const stillActive = { OR: [{ suspension: null }, { suspension: { until: { lte: expect.any(Date) } } }] };
const line = {
  position: 0, quantity: "1", unit: null, brand: null, modifiers: [], packageQuantity: null, packageUnit: null,
  ingredient: { name: "Egg", normalizedName: "egg" },
};
const row = (id: string, day: number, more: object = {}) => ({
  id, name: `Recipe ${id}`, description: null, mealType: "dinner", timeMinutes: 20, servings: 2, isFavorite: true,
  instructions: ["Cook."], sourceUrl: "https://www.example.com/dish", updatedAt: new Date("2026-12-01"), createdAt: new Date("2026-12-01"),
  image: { updatedAt: new Date("2026-12-01"), isFromSource: false }, ingredients: [line], userId: "sam",
  share: { recipeId: id, sharedAt: new Date(Date.UTC(2026, 11, day)) }, user: { id: "sam", name: "Sam", photo: null }, ...more,
});
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation((work: Promise<unknown>[]) => Promise.all(work));
  db.user.findUnique.mockResolvedValue({ friendsSeenAt: new Date(Date.UTC(2026, 11, 5)) });
  db.pantryItem.findMany.mockResolvedValue([]);
  db.recipe.findUnique.mockResolvedValue(null);
  db.recipe.create.mockResolvedValue({ id: "copy" });
  db.contentReport.count.mockResolvedValue(0);
  db.contentReport.create.mockResolvedValue({ id: "report" });
  db.reportPhoto.deleteMany.mockResolvedValue({ count: 0 });
});

describe("friends' recipes", () => {
  it("lists newest shared first, marks new ones, and hides favorites and website photos", async () => {
    db.recipe.findMany.mockResolvedValue([row("old", 3), row("new", 8, { image: { updatedAt: new Date(), isFromSource: true } })]);
    const page = wire(await listFriendRecipes(me, {}));
    expect(isFriendRecipePage(page)).toBe(true);
    expect(page.recipes.map(({ id, isNew, isFavorite }: { id: string; isNew: boolean; isFavorite: boolean }) => [id, isNew, isFavorite]))
      .toEqual([["new", true, false], ["old", false, false]]);
    expect(page.recipes[0].imageUrl).toBeNull();
    expect(page.recipes[1].imageUrl).toBe("/api/recipes/old/image");
    expect(db.recipe.findMany.mock.calls[0][0].where.AND[0]).toEqual({ ...sharedWith(me), user: { friendships: { some: { friendId: me } }, ...stillActive } });
  });

  it("gives Home the newest first, without copies of your own or ones you saved", async () => {
    db.recipe.findMany.mockResolvedValueOnce([row("old", 3), row("saved", 9), row("new", 8)]).mockResolvedValueOnce([{ savedFromRecipeId: "saved" }]);
    expect((await listUnsavedFriendRecipes(me)).map(({ id, isNew }) => [id, isNew])).toEqual([["new", true], ["old", false]]);
    expect(db.recipe.findMany.mock.calls[0][0].where.AND[1]).toEqual({ OR: [{ savedFromUserId: null }, { savedFromUserId: { not: me } }] });
  });

  it("opens only recipes a friend still shares", async () => {
    db.recipe.findFirst.mockResolvedValue(null);
    await expect(getFriendRecipe(me, "r")).rejects.toMatchObject({ code: "not_found" });
    await expect(saveFriendRecipe(me, "r")).rejects.toMatchObject({ code: "not_found" });
    for (const [{ where }] of db.recipe.findFirst.mock.calls) {
      expect(where).toEqual({ id: "r", share: { isNot: null }, holds: { none: {} }, user: { friendships: { some: { friendId: me } }, ...stillActive } });
    }
    expect(db.recipe.create).not.toHaveBeenCalled();
  });

  it("returns a detail both apps accept, with this person's own copy", async () => {
    db.recipe.findFirst.mockResolvedValue(row("r", 3, { notes: ["Too salty"] }));
    db.recipe.findUnique.mockResolvedValue({ id: "copy" });
    const detail = wire(await getFriendRecipe(me, "r"));
    expect(isFriendRecipeDetail(detail)).toBe(true);
    expect(detail).not.toHaveProperty("notes");
    expect(detail).toMatchObject({ sourceUrl: "https://www.example.com/dish", savedRecipeId: "copy", isFavorite: false, availability: { total: 1, available: 0 } });
  });
});

describe("saving a friend's recipe", () => {
  it("makes a separate copy, without the location hidden in its photo", async () => {
    const photo = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } })
      .withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } }).jpeg().toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    db.recipe.findFirst.mockResolvedValue(row("r", 3, { image: { data: photo, mimeType: "image/jpeg", thumbnail: null, isFromSource: false }, notes: ["Too salty"] }));
    await expect(saveFriendRecipe(me, "r")).resolves.toBe("copy");
    const { data } = db.recipe.create.mock.calls[0][0];
    expect(data).toMatchObject({ userId: me, savedFromRecipeId: "r", savedFromUserId: "sam", sourceUrl: "https://www.example.com/dish" });
    expect(data).not.toHaveProperty("share");
    expect(data).not.toHaveProperty("notes");
    const [egg] = db.ingredient.createMany.mock.calls[0][0].data;
    expect(egg).toEqual({ id: expect.any(String), name: "Egg", normalizedName: "egg" });
    expect(data.ingredients.createMany.data).toEqual([expect.objectContaining({ ingredientId: egg.id, position: 0, quantity: "1" })]);
    expect((await sharp(data.image.create.data).metadata()).exif).toBeUndefined();
  });

  it("leaves out a photo that belongs to a website", async () => {
    db.recipe.findFirst.mockResolvedValue(row("r", 3, { image: { data: Buffer.from("x"), mimeType: "image/jpeg", thumbnail: null, isFromSource: true } }));
    await saveFriendRecipe(me, "r");
    expect(db.recipe.create.mock.calls[0][0].data).not.toHaveProperty("image");
  });

  it("returns the first copy the second time", async () => {
    db.recipe.findUnique.mockResolvedValue({ id: "copy" });
    await expect(saveFriendRecipe(me, "r")).resolves.toBe("copy");
    expect(db.recipe.create).not.toHaveBeenCalled();
  });

  it("returns the winning copy when two taps save at once", async () => {
    db.recipe.findFirst.mockResolvedValue(row("r", 3, { image: null }));
    db.recipe.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("Unique", { code: "P2002", clientVersion: "test" }));
    db.recipe.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "first" });
    await expect(saveFriendRecipe(me, "r")).resolves.toBe("first");
  });
});

describe("shareRecipes", () => {
  it("refuses the whole change when a recipe is not yours", async () => {
    db.recipe.findMany.mockResolvedValue([{ id: "a" }]);
    await expect(shareRecipes(me, { recipeIds: ["a", "theirs"], isShared: true })).rejects.toMatchObject({ code: "not_found" });
    expect(db.recipeShare.createMany).not.toHaveBeenCalled();
  });

  it("shows and hides your own", async () => {
    db.recipe.findMany.mockResolvedValue([row("a", 3)]);
    db.recipe.count.mockResolvedValue(1);
    await expect(shareRecipes(me, { recipeIds: ["a", "a"], isShared: true })).resolves.toBe(1);
    expect(db.recipeShare.createMany).toHaveBeenCalledWith({ data: [{ recipeId: "a" }], skipDuplicates: true });
    await shareRecipes(me, { recipeIds: ["a"], isShared: false });
    expect(db.recipeShare.deleteMany).toHaveBeenCalledWith({ where: { recipeId: { in: ["a"] } } });
  });
});

describe("reports", () => {
  it("keeps the report even when the email fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("ACCESS_REQUEST_TO_EMAIL", "owner@example.com");
    sendEmail.mockRejectedValue(new Error("offline"));
    db.recipe.findFirst.mockResolvedValue(row("r", 3));
    await expect(sendReport(me, { recipeId: "r", reason: "copied" })).resolves.toBeUndefined();
    expect(db.contentReport.create.mock.calls[0][0].data).toMatchObject({ reporterId: me, reportedUserId: "sam", snapshot: { recipe: { name: "Recipe r" } } });
    expect(sendEmail).toHaveBeenCalledOnce();
    vi.unstubAllEnvs();
  });

  it("saves the photo friends can see, and never emails it", async () => {
    vi.stubEnv("ACCESS_REQUEST_TO_EMAIL", "owner@example.com");
    const data = new Uint8Array([1, 2]);
    const image = { data, mimeType: "image/jpeg", isFromSource: false };
    const user = { name: "Sam", email: "sam@example.com" };
    db.recipe.findFirst.mockResolvedValueOnce(row("r", 3, { image, user }));
    await sendReport(me, { recipeId: "r", reason: "child-safety" });
    expect(db.contentReport.create.mock.calls[0][0].data).toMatchObject({
      photo: { create: { data, mimeType: "image/jpeg" } }, snapshot: { personEmail: "sam@example.com" },
    });
    const { subject, text } = sendEmail.mock.calls[0][0];
    expect(subject).toBe("URGENT Pantry report: a shared recipe");
    expect(text).toContain("pnpm moderate --report report");
    expect(Object.keys(sendEmail.mock.calls[0][0]).sort()).toEqual(["label", "subject", "text", "to"]);

    db.recipe.findFirst.mockResolvedValueOnce(row("r", 3, { image: { ...image, isFromSource: true }, user }));
    await sendReport(me, { recipeId: "r", reason: "other" });
    expect(db.contentReport.create.mock.calls[1][0].data).not.toHaveProperty("photo");
    expect(sendEmail.mock.calls[1][0].subject).toBe("Pantry report: a shared recipe");
    vi.unstubAllEnvs();
  });

  it("only accepts a report about something shared with you, and limits how many", async () => {
    db.recipe.findFirst.mockResolvedValue(null);
    await expect(sendReport(me, { recipeId: "r", reason: "other" })).rejects.toMatchObject({ code: "not_found" });
    db.recipe.findFirst.mockResolvedValue(row("r", 3));
    db.contentReport.count.mockResolvedValue(20);
    await expect(sendReport(me, { recipeId: "r", reason: "other" })).rejects.toMatchObject({ code: "limit_reached" });
  });

  it("is about one thing", () => {
    const id = "cm12345678901234567890123";
    expect(reportSchema.safeParse({ recipeId: id, reason: "other" }).success).toBe(true);
    expect(reportSchema.safeParse({ reason: "other" }).success).toBe(false);
    expect(reportSchema.safeParse({ recipeId: id, friendId: id, reason: "other" }).success).toBe(false);
  });
});

describe("shared helpers", () => {
  it("shows your own ideas first, with room for a friend's", () => {
    const own = (count: number) => Array.from({ length: count }, (_, index) => ({ recipe: { id: `own-${index}` } })) as unknown as HomeResponse["recommendations"];
    const friends = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `friend-${index}` })) as unknown as HomeResponse["friendRecommendations"];
    const counts = (mine: number, theirs: number) => {
      const ideas = pantryIdeas({ recommendations: own(mine), friendRecommendations: friends(theirs) });
      return [ideas.own.length, ideas.friends.length];
    };
    expect(counts(4, 0)).toEqual([4, 0]);
    expect(counts(4, 3)).toEqual([3, 1]);
    expect(counts(2, 3)).toEqual([2, 2]);
    expect(counts(0, 1)).toEqual([0, 1]);
  });

  it("points to what is missing when there is nothing to cook", () => {
    const next = (pantryCount: number, recipeCount: number, hasOnlyPlannedMatches = false) => emptyIdeas({ pantryCount, recipeCount, hasOnlyPlannedMatches }).next;
    expect(next(0, 0)).toBe("pantry");
    expect(next(0, 3)).toBe("pantry");
    expect(next(3, 0)).toBe("bank");
    expect(next(3, 3)).toBe("pantry");
    expect(next(3, 3, true)).toBe("recipes");
  });

  it("finds an invite in a code, a link or a whole message, and nothing else", () => {
    const token = `${"aB3_-".repeat(8)}xyz`;
    for (const text of [
      `https://pantry.example/friends/invite#${token}`, `http://localhost:3000/friends/invite#${token} `, `pantry://friends/invite?token=${token}`,
      `Let’s share recipes on Pantry. This link adds you as a friend:\nhttps://pantry.example/friends/invite#${token}\nSee you!`, `pantry.example/friends/invite%23${token}`,
    ]) {
      expect(readInviteToken(text)).toBe(token);
    }
    for (const text of ["", token, "https://pantry.example/friends/invite", `https://pantry.example/friends/invite#${token.slice(1)}`, `https://pantry.example/friends/invite#${token}x`, `https://example.com/#${token}`]) {
      expect(readInviteToken(text)).toBeNull();
    }
  });

  it("keeps every dark square of a QR code", () => {
    const squares = toQR(`https://pantry.example/friends/invite#${"a".repeat(43)}`);
    const { size, runs } = toQrCode(squares);
    const drawn = new Uint8Array(size * size);
    for (const { x, y, length } of runs) {
      expect(x + length).toBeLessThanOrEqual(size);
      drawn.fill(1, y * size + x, y * size + x + length);
    }
    expect(drawn).toEqual(squares);
  });

  it("names a recipe's site only for web addresses", () => {
    expect(recipeSourceName("https://www.Example.com/a?b=c")).toBe("example.com");
    expect(recipeSourceName("javascript:alert(1)")).toBeNull();
    expect(recipeSourceName(null)).toBeNull();
  });
});
