"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import BankLibrary from "@/components/recipe-bank/BankLibrary";
import FriendsLibrary from "@/components/friends/FriendsLibrary";
import RecipeLibrary from "@/components/RecipeLibrary";

/** The Recipes page: your own recipe book, the recipes friends share, or Pantry's own recipe ideas. The address says which, so Back works. */
export default function RecipeBook() {
  const searchParams = useSearchParams();
  const isFriends = searchParams.get("view") === "friends";
  const isIdeas = searchParams.get("view") === "ideas";
  const isShared = searchParams.get("filter") === "shared";
  const sides = (
    <nav aria-label="Whose recipes" className="flex w-full rounded-full bg-[#f0ede3] p-1 sm:w-[27rem]">
      {[{ href: "/recipes", label: "My recipes", isCurrent: !isFriends && !isIdeas }, { href: "/recipes?view=friends", label: "From friends", isCurrent: isFriends }, { href: "/recipes?view=ideas", label: "Recipe ideas", isCurrent: isIdeas }].map(({ href, label, isCurrent }) => (
        <Link aria-current={isCurrent ? "page" : undefined} className={`flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-full px-2 text-sm sm:px-4 font-bold focus-visible:outline-2 focus-visible:outline-[#35644f] ${isCurrent ? "bg-white text-[#1c2c24] shadow-sm" : "text-[#5d6b61] hover:text-[#1c2c24]"}`} href={href} key={href} scroll={false}>{label}</Link>
      ))}
    </nav>
  );

  if (isIdeas) {
    return <BankLibrary sides={sides} />;
  }
  return isFriends ? <FriendsLibrary friendId={searchParams.get("friend")} sides={sides} /> : <RecipeLibrary initialFilter={isShared ? "shared" : "all"} key={isShared ? "shared" : "all"} sides={sides} />;
}
