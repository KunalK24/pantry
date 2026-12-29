"use client";

import { accountInitial, accountPhotoPath, type AccountUser } from "@pantry/shared/account";
import { friendPhotoPath, type Friend } from "@pantry/shared/friends";
import Image from "next/image";
import { useState } from "react";

type AvatarProps = { path: string | null; initial: string; label: string; className: string };

/** A person's photo, or their initial without one. `className` sets its size and the initial's. */
export function Avatar({ path, initial, label, className }: AvatarProps) {
  const [failedPath, setFailedPath] = useState<string | null>(null);

  return path && failedPath !== path ? (
    <Image alt={label} className={`shrink-0 rounded-full bg-[#f0ede3] object-cover ${className}`} height={512} onError={() => setFailedPath(path)} src={path} unoptimized width={512} />
  ) : (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-[#1d4435] [font-family:Georgia,serif] font-bold text-[#fff4df] ${className}`}>
      {initial}
    </span>
  );
}

/** The signed-in person. */
export default function ProfileAvatar({ user, className }: { user: AccountUser; className: string }) {
  return <Avatar className={className} initial={accountInitial(user)} label="Your profile photo" path={accountPhotoPath(user.photoVersion)} />;
}

/** A friend. Their name is always shown beside it, so the photo needs no description of its own. */
export function FriendAvatar({ friend, className }: { friend: Friend; className: string }) {
  return <Avatar className={className} initial={accountInitial({ name: friend.name, email: "" })} label="" path={friendPhotoPath(friend)} />;
}
