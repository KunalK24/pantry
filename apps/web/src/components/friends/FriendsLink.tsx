"use client";

import Link from "next/link";

import ActionIcon from "@/components/ActionIcon";
import { useFriends } from "@/hooks/useFriends";

/** Opens Friends, with a dot when something new has been shared. */
export default function FriendsLink() {
  const hasNew = useFriends().data?.hasNew ?? false;

  return (
    <Link aria-label={hasNew ? "Friends, something new" : "Friends"} className="pantry-button-secondary relative" href="/friends">
      <ActionIcon action="friends" className="h-5 w-5" />
      Friends
      {hasNew ? <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-[#a04d38] bg-[#ecc068]" /> : null}
    </Link>
  );
}
