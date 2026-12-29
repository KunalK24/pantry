"use client";

import { accountInitial, accountPhotoPath, type AccountUser } from "@pantry/shared/account";
import Image from "next/image";
import { useState } from "react";

/** The signed-in person's photo, or their initial without one. `className` sets its size and the initial's. */
export default function ProfileAvatar({ user, className }: { user: AccountUser; className: string }) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const path = accountPhotoPath(user.photoVersion);

  return path && failedPath !== path ? (
    <Image alt="Your profile photo" className={`shrink-0 rounded-full bg-[#f0ede3] object-cover ${className}`} height={512} onError={() => setFailedPath(path)} src={path} unoptimized width={512} />
  ) : (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-[#1d4435] [font-family:Georgia,serif] font-bold text-[#fff4df] ${className}`}>
      {accountInitial(user)}
    </span>
  );
}
