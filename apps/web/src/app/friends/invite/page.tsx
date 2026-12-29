import type { Metadata } from "next";

import AuthShelf from "@/components/AuthShelf";
import AcceptInvite from "@/components/friends/AcceptInvite";

export const metadata: Metadata = {
  title: "Share recipes on Pantry",
  description: "A friend invited you to share recipes on Pantry.",
  robots: { index: false },
};

export default function Page() {
  return <AuthShelf><div className="rounded-[1.75rem] bg-white p-6 sm:p-8"><AcceptInvite /></div></AuthShelf>;
}
