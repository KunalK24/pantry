import type { Friend } from "@pantry/shared/friends";
import Link from "next/link";
import type { ReactNode } from "react";

import { FriendAvatar } from "@/components/ProfileAvatar";

const tile = "flex w-24 flex-col items-center gap-2 rounded-2xl p-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[#35644f]";
const tileName = "line-clamp-2 text-sm font-bold leading-tight [overflow-wrap:anywhere]";
const circle = "flex size-16 items-center justify-center rounded-full";

function FilterTile({ href, isSelected, name, children }: { href: string; isSelected: boolean; name: string; children: ReactNode }) {
  return (
    <Link aria-current={isSelected ? "true" : undefined} className={`${tile} ${isSelected ? "bg-[#e4ede5]" : "hover:bg-[#edf3ed]"}`} href={href} scroll={false}>
      <span className={`rounded-full ${isSelected ? "outline-3 outline-offset-2 outline-[#1d4435]" : ""}`}>{children}</span>
      <span className={tileName}>{name}</span>
    </Link>
  );
}

/** Shows only this friend's recipes. */
export default function FriendTile({ friend, isSelected }: { friend: Friend; isSelected: boolean }) {
  return <FilterTile href={`/recipes?view=friends&friend=${friend.id}`} isSelected={isSelected} name={friend.name}><FriendAvatar className="size-16 text-3xl" friend={friend} /></FilterTile>;
}

export function EveryoneTile({ isSelected }: { isSelected: boolean }) {
  return <FilterTile href="/recipes?view=friends" isSelected={isSelected} name="Everyone"><span aria-hidden="true" className={`${circle} bg-[#cfdccb] [font-family:Georgia,serif] text-xl font-bold text-[#1c2c24]`}>All</span></FilterTile>;
}

export function AddFriendTile({ onClick }: { onClick: () => void }) {
  return (
    <button aria-label="Add a friend" className={`${tile} hover:bg-[#edf3ed]`} onClick={onClick} type="button">
      <span aria-hidden="true" className={`${circle} bg-[#ecc068] text-3xl text-[#1c2c24]`}>+</span>
      <span className={tileName}>Add</span>
    </button>
  );
}
