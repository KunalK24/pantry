import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  const model = () => ({
    findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(),
    createMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn(),
  });
  const models = { user: model(), userPhoto: model(), friendship: model(), friendInvite: model(), userBlock: model(), recipe: model() };
  return { ...models, $transaction: vi.fn(async (work: unknown) => typeof work === "function" ? work(models) : Promise.all(work as Promise<unknown>[])) };
});
const publicOrigin = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/public-origin", () => ({ publicOrigin }));

import { isInviteToken } from "@pantry/shared/friends";

import { acceptFriendInvite, blockFriend, createFriendInvite, listFriendDates, listFriends, previewFriendInvite, removeFriend } from "@/services/friend-service";

const me = "me";
const sam = { id: "sam", name: "Sam", photo: null };
const token = "a".repeat(43);

beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation(async (work: unknown) => typeof work === "function" ? work(db) : Promise.all(work as Promise<unknown>[]));
  publicOrigin.mockReturnValue("https://pantry.example");
  db.user.findUnique.mockResolvedValue({ name: "Me", friendsSeenAt: null });
  db.friendInvite.findFirst.mockResolvedValue({ id: "invite", inviter: sam });
  db.friendInvite.updateMany.mockResolvedValue({ count: 1 });
  db.friendInvite.findMany.mockResolvedValue([]);
  db.friendship.findUnique.mockResolvedValue(null);
  db.friendship.deleteMany.mockResolvedValue({ count: 2 });
  db.userBlock.findFirst.mockResolvedValue(null);
  db.recipe.count.mockResolvedValue(0);
});

describe("friend invites", () => {
  it("puts the token after # and stores only its hash, for 7 days", async () => {
    const { url, expiresAt } = await createFriendInvite(me);
    const [address, secret] = url.split("#");
    expect(address).toBe("https://pantry.example/friends/invite");
    expect(isInviteToken(secret)).toBe(true);
    expect(JSON.stringify(db.friendInvite.create.mock.calls)).not.toContain(secret);
    const days = (Date.parse(expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
  });

  it("needs a name, so friends know who is asking", async () => {
    db.user.findUnique.mockResolvedValue({ name: null });
    await expect(createFriendInvite(me)).rejects.toMatchObject({ code: "name_required" });
    await expect(acceptFriendInvite(me, token)).rejects.toMatchObject({ code: "name_required" });
    expect(db.friendInvite.create).not.toHaveBeenCalled();
    expect(db.friendship.createMany).not.toHaveBeenCalled();
  });

  it("keeps at most 20 links open by replacing the oldest", async () => {
    db.friendInvite.findMany.mockResolvedValue([{ id: "oldest" }]);
    await createFriendInvite(me);
    expect(db.friendInvite.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { inviterId: me, usedAt: null, expiresAt: { gt: expect.any(Date) } }, orderBy: { createdAt: "desc" }, skip: 19,
    }));
    expect(db.friendInvite.deleteMany).toHaveBeenCalledWith({
      where: { inviterId: me, OR: [{ expiresAt: { lte: expect.any(Date) } }, { id: { in: ["oldest"] } }] },
    });
    expect(db.friendInvite.create).toHaveBeenCalledOnce();
  });

  it("only looks for unused links that have not expired", async () => {
    db.friendInvite.findFirst.mockResolvedValue(null);
    await expect(acceptFriendInvite(me, token)).rejects.toMatchObject({ code: "invite_unavailable" });
    expect(db.friendInvite.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { tokenHash: expect.not.stringContaining(token), usedAt: null, expiresAt: { gt: expect.any(Date) }, inviter: expect.objectContaining({ OR: expect.any(Array) }) },
    }));
  });

  it("connects both people", async () => {
    await expect(acceptFriendInvite(me, token)).resolves.toEqual({ id: "sam", name: "Sam", photoVersion: null });
    expect(db.friendship.createMany).toHaveBeenCalledWith({
      data: [{ userId: me, friendId: "sam" }, { userId: "sam", friendId: me }], skipDuplicates: true,
    });
  });

  it("adds nobody when someone else claimed the link first", async () => {
    db.friendInvite.updateMany.mockResolvedValue({ count: 0 });
    await expect(acceptFriendInvite(me, token)).rejects.toMatchObject({ code: "invite_unavailable" });
    expect(db.friendship.createMany).not.toHaveBeenCalled();
  });

  it("keeps the link for someone else when the two are already friends", async () => {
    db.friendship.findUnique.mockResolvedValue({ userId: me });
    await expect(acceptFriendInvite(me, token)).resolves.toMatchObject({ id: "sam" });
    expect(db.friendInvite.updateMany).not.toHaveBeenCalled();
  });

  it("cannot be accepted by its sender, or across a block", async () => {
    await expect(acceptFriendInvite("sam", token)).rejects.toMatchObject({ code: "invite_unavailable" });
    db.userBlock.findFirst.mockResolvedValue({ blockerId: "sam" });
    await expect(acceptFriendInvite(me, token)).rejects.toMatchObject({ code: "invite_unavailable" });
    // The page also gives nothing away about the block.
    await expect(previewFriendInvite(token, me)).rejects.toMatchObject({ code: "invite_unavailable" });
    expect(db.friendship.createMany).not.toHaveBeenCalled();
  });

  it("previews who sent it, by who is looking", async () => {
    await expect(previewFriendInvite(token, null)).resolves.toEqual({ inviter: { name: "Sam", photo: null }, state: "signed-out" });
    await expect(previewFriendInvite(token, "sam")).resolves.toMatchObject({ state: "own" });
    await expect(previewFriendInvite(token, me)).resolves.toMatchObject({ state: "ready" });
    db.friendship.findUnique.mockResolvedValue({ userId: me });
    await expect(previewFriendInvite(token, me)).resolves.toMatchObject({ state: "already-friends" });
  });
});

describe("ending a friendship", () => {
  it("removes both directions", async () => {
    await removeFriend(me, "sam");
    expect(db.friendship.deleteMany).toHaveBeenCalledWith({ where: { OR: [{ userId: me, friendId: "sam" }, { userId: "sam", friendId: me }] } });
  });

  it("only blocks people who are friends", async () => {
    await blockFriend(me, "sam");
    expect(db.userBlock.createMany).toHaveBeenCalledWith({ data: [{ blockerId: me, blockedId: "sam" }], skipDuplicates: true });
    db.userBlock.createMany.mockClear();
    db.friendship.deleteMany.mockResolvedValue({ count: 0 });
    await expect(blockFriend(me, "stranger")).rejects.toMatchObject({ code: "not_found" });
    expect(db.userBlock.createMany).not.toHaveBeenCalled();
  });
});

describe("listFriends", () => {
  const friendship = { createdAt: new Date("2026-12-01"), friend: { ...sam, _count: { recipes: 2 } } };

  it("never returns an email address", async () => {
    db.friendship.findMany.mockResolvedValue([friendship]);
    db.userBlock.findMany.mockResolvedValue([]);
    await listFriends(me);
    expect(JSON.stringify(db.friendship.findMany.mock.calls)).not.toContain("email");
  });

  it("knows when each friend was added", async () => {
    db.friendship.findMany.mockResolvedValue([{ friendId: "sam", createdAt: friendship.createdAt }]);
    expect((await listFriendDates(me)).get("sam")).toEqual(friendship.createdAt);
    expect(db.friendship.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: me } }));
  });

  it("leaves a friend's copies of your own recipes out of the count, as the list does", async () => {
    db.friendship.findMany.mockResolvedValue([friendship]);
    db.userBlock.findMany.mockResolvedValue([]);
    await expect(listFriends(me)).resolves.toMatchObject({ friends: [{ name: "Sam", recipeCount: 2 }] });
    const notMine = { OR: [{ savedFromUserId: null }, { savedFromUserId: { not: me } }] };
    expect(db.friendship.findMany.mock.calls.at(-1)?.[0].select.friend.select._count.select.recipes.where).toMatchObject(notMine);
  });
});
