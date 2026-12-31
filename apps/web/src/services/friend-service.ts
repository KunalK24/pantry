import { createHash, randomBytes } from "node:crypto";

import type { Friend, FriendInviteLink, FriendInvitePreview, FriendsResponse } from "@pantry/shared/friends";

import { Prisma } from "@/generated/prisma/client";
import { notSuspended } from "@/lib/account-suspension";
import { prisma } from "@/lib/prisma";
import { PROFILE_PHOTO_MIME } from "@/lib/profile-photo";
import { publicOrigin } from "@/lib/public-origin";
import { notHeld } from "@/lib/report-evidence";

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_OPEN_INVITES = 20;

export type FriendErrorCode = "not_found" | "name_required" | "invite_unavailable" | "limit_reached" | "unavailable";

/** A request about friends that cannot be carried out, for a reason the person can be told. */
export class FriendError extends Error {
  constructor(public readonly code: FriendErrorCode) {
    super(code);
    this.name = "FriendError";
  }
}

/** Recipes this person may see because a friend shows them. Removing, blocking or suspending a friend ends it at once. */
export const sharedWith = (viewerId: string) => ({
  share: { isNot: null },
  ...notHeld,
  user: { friendships: { some: { friendId: viewerId } }, ...notSuspended() },
}) satisfies Prisma.RecipeWhereInput;

/** A friend's copy of one of your own recipes is not news to you. */
export const notCopiedFrom = (userId: string): Prisma.RecipeWhereInput => ({
  OR: [{ savedFromUserId: null }, { savedFromUserId: { not: userId } }],
});

export const friendSelect = {
  id: true,
  name: true,
  photo: { select: { updatedAt: true } },
} satisfies Prisma.UserSelect;

export function toFriend({ id, name, photo }: Prisma.UserGetPayload<{ select: typeof friendSelect }>): Friend {
  return { id, name: name ?? "A friend", photoVersion: photo ? photo.updatedAt.getTime().toString(36) : null };
}

function hashInviteToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

/** Friends see each other's names, so both need one before they connect. */
async function requireName(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  if (!user?.name) {
    throw new FriendError("name_required");
  }
}

export async function listFriends(userId: string): Promise<FriendsResponse> {
  const [friendships, blocks, sharedCount] = await Promise.all([
    prisma.friendship.findMany({
      where: { userId, friend: notSuspended() },
      select: {
        friend: { select: { ...friendSelect, _count: { select: { recipes: { where: { share: { isNot: null }, ...notHeld, ...notCopiedFrom(userId) } } } } } },
      },
    }),
    prisma.userBlock.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: "desc" },
      select: { blocked: { select: { id: true, name: true } } },
    }),
    prisma.recipe.count({ where: { userId, share: { isNot: null }, ...notHeld } }),
  ]);

  return {
    friends: friendships.map(({ friend }) => ({ ...toFriend(friend), recipeCount: friend._count.recipes }))
      .sort((left, right) => left.name.localeCompare(right.name)),
    blocked: blocks.map(({ blocked }) => ({ id: blocked.id, name: blocked.name ?? "Someone" })),
    sharedCount,
  };
}

/** When each friend was added, by their ID. */
export async function listFriendDates(userId: string): Promise<Map<string, Date>> {
  const friendships = await prisma.friendship.findMany({ where: { userId }, select: { friendId: true, createdAt: true } });
  return new Map(friendships.map(({ friendId, createdAt }) => [friendId, createdAt]));
}

/** Remembers that everything shared so far has been seen. */
export async function markFriendsSeen(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { friendsSeenAt: new Date() } });
}

export async function getFriendPhoto(userId: string, friendId: string) {
  return prisma.userPhoto.findFirst({
    where: { userId: friendId, user: { friendships: { some: { friendId: userId } }, ...notSuspended() } },
    select: { data: true },
  });
}

/** A link that adds one person. The token follows "#", so browsers keep it out of server logs and referrers. */
export async function createFriendInvite(userId: string): Promise<FriendInviteLink> {
  const origin = publicOrigin();
  if (!origin) {
    throw new FriendError("unavailable");
  }
  await requireName(userId);
  const now = new Date();
  // Showing a code makes an invite, so the oldest open ones make way instead of stopping a new one.
  const replaced = await prisma.friendInvite.findMany({
    where: { inviterId: userId, usedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
    skip: MAX_OPEN_INVITES - 1,
    select: { id: true },
  });

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITE_LIFETIME_MS);
  await prisma.$transaction([
    prisma.friendInvite.deleteMany({ where: { inviterId: userId, OR: [{ expiresAt: { lte: now } }, { id: { in: replaced.map(({ id }) => id) } }] } }),
    prisma.friendInvite.create({ data: { inviterId: userId, tokenHash: hashInviteToken(token), expiresAt } }),
  ]);
  return { url: `${origin}/friends/invite#${token}`, expiresAt: expiresAt.toISOString() };
}

async function findOpenInvite(token: string) {
  const invite = await prisma.friendInvite.findFirst({
    // A join would send the photo as JSON text, which is larger than the photo itself.
    relationLoadStrategy: "query",
    where: { tokenHash: hashInviteToken(token), usedAt: null, expiresAt: { gt: new Date() }, inviter: notSuspended() },
    select: { id: true, inviter: { select: { ...friendSelect, photo: { select: { updatedAt: true, data: true } } } } },
  });
  if (!invite) {
    throw new FriendError("invite_unavailable");
  }
  return invite;
}

const blockBetween = (userId: string, otherId: string) => ({
  OR: [{ blockerId: userId, blockedId: otherId }, { blockerId: otherId, blockedId: userId }],
}) satisfies Prisma.UserBlockWhereInput;

/** Who sent an invite. Anyone holding the link may see this, signed in or not. */
export async function previewFriendInvite(token: string, viewerId: string | null): Promise<FriendInvitePreview> {
  const { inviter } = await findOpenInvite(token);
  const preview = {
    name: toFriend(inviter).name,
    photo: inviter.photo ? `data:${PROFILE_PHOTO_MIME};base64,${Buffer.from(inviter.photo.data).toString("base64")}` : null,
  };
  if (!viewerId) {
    return { inviter: preview, state: "signed-out" };
  }
  if (viewerId === inviter.id) {
    return { inviter: preview, state: "own" };
  }
  const [friendship, block] = await Promise.all([
    prisma.friendship.findUnique({ where: { userId_friendId: { userId: viewerId, friendId: inviter.id } }, select: { userId: true } }),
    prisma.userBlock.findFirst({ where: blockBetween(viewerId, inviter.id), select: { blockerId: true } }),
  ]);
  // Being blocked looks the same as an expired link.
  if (block) {
    throw new FriendError("invite_unavailable");
  }
  return { inviter: preview, state: friendship ? "already-friends" : "ready" };
}

export async function acceptFriendInvite(userId: string, token: string): Promise<Friend> {
  await requireName(userId);
  const { id, inviter } = await findOpenInvite(token);
  if (inviter.id === userId) {
    throw new FriendError("invite_unavailable");
  }

  await prisma.$transaction(async (tx) => {
    if (await tx.userBlock.findFirst({ where: blockBetween(userId, inviter.id), select: { blockerId: true } })) {
      throw new FriendError("invite_unavailable");
    }
    if (await tx.friendship.findUnique({ where: { userId_friendId: { userId, friendId: inviter.id } }, select: { userId: true } })) {
      return;
    }
    // Only one person can claim the link, even when two open it together.
    const claimed = await tx.friendInvite.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new FriendError("invite_unavailable");
    }
    await tx.friendship.createMany({
      data: [{ userId, friendId: inviter.id }, { userId: inviter.id, friendId: userId }],
      skipDuplicates: true,
    });
  });
  return toFriend(inviter);
}

const friendshipBetween = (userId: string, otherId: string) => ({
  OR: [{ userId, friendId: otherId }, { userId: otherId, friendId: userId }],
}) satisfies Prisma.FriendshipWhereInput;

/** Both people stop seeing each other's recipes. Copies already saved stay. */
export async function removeFriend(userId: string, friendId: string) {
  const { count } = await prisma.friendship.deleteMany({ where: friendshipBetween(userId, friendId) });
  if (count === 0) {
    throw new FriendError("not_found");
  }
}

/** Removes a friend and stops either person from adding the other again. */
export async function blockFriend(userId: string, friendId: string) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.friendship.deleteMany({ where: friendshipBetween(userId, friendId) });
    if (count === 0) {
      throw new FriendError("not_found");
    }
    await tx.userBlock.createMany({ data: [{ blockerId: userId, blockedId: friendId }], skipDuplicates: true });
  });
}

/** Lets someone be invited again. It does not make them a friend. */
export async function unblockPerson(userId: string, blockedId: string) {
  await prisma.userBlock.deleteMany({ where: { blockerId: userId, blockedId } });
}
