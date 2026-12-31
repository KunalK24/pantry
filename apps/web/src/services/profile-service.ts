import type { AccountUser } from "@pantry/shared/account";

import { assertContentAllowed } from "@/lib/content-filter";
import { imageContentError } from "@/lib/image-upload";
import { prisma } from "@/lib/prisma";
import { makeProfilePhoto } from "@/lib/profile-photo";
import type { ProfilePhotoInput } from "@/schemas/auth";
import { accountUserSelect, toAccountUser } from "@/services/auth-service";

export class InvalidProfilePhotoError extends Error {
  constructor() {
    super("Profile photo could not be read");
    this.name = "InvalidProfilePhotoError";
  }
}

export async function getProfile(userId: string): Promise<AccountUser | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: accountUserSelect });
  return user ? toAccountUser(user) : null;
}

export async function updateProfileName(userId: string, name: string): Promise<AccountUser> {
  await assertContentAllowed([{ kind: "personName", text: name }]);
  return toAccountUser(await prisma.user.update({
    where: { id: userId },
    data: { name },
    select: accountUserSelect,
  }));
}

export async function saveProfilePhoto(userId: string, input: ProfilePhotoInput): Promise<AccountUser> {
  if (imageContentError(input.data, input.mimeType) !== null) {
    throw new InvalidProfilePhotoError();
  }
  const photo = await makeProfilePhoto(Buffer.from(input.data, "base64")).catch(() => {
    throw new InvalidProfilePhotoError();
  });
  const data = Uint8Array.from(photo);

  return toAccountUser(await prisma.user.update({
    where: { id: userId },
    data: { photo: { upsert: { create: { data }, update: { data } } } },
    select: accountUserSelect,
  }));
}

export async function deleteProfilePhoto(userId: string): Promise<AccountUser | null> {
  await prisma.userPhoto.deleteMany({ where: { userId } });
  return getProfile(userId);
}

export async function getProfilePhoto(userId: string) {
  return prisma.userPhoto.findUnique({ where: { userId }, select: { data: true } });
}
