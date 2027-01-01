"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";

import AppNav from "@/components/AppNav";

export default function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const normalizedPathname =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;
  const hideHeader =
    // The signed-in home and the landing page share this address, and each has its own header.
    normalizedPathname === "/" ||
    // The landing page is prerendered as /welcome, then shown at "/" by the proxy. Without this, its HTML
    // carries a second header that React leaves on screen, even after moving into the app.
    normalizedPathname === "/welcome" ||
    normalizedPathname === "/account" ||
    normalizedPathname === "/recipes" ||
    normalizedPathname.startsWith("/recipes/") ||
    normalizedPathname.startsWith("/recipe-ideas/") ||
    // An invite can be opened signed out, so it keeps the shared header.
    (normalizedPathname.startsWith("/friends/") && normalizedPathname !== "/friends/invite") ||
    normalizedPathname === "/pantry" ||
    normalizedPathname.startsWith("/pantry/") ||
    normalizedPathname === "/grocery-list" ||
    normalizedPathname === "/meal-planner";

  return (
    <>
      {hideHeader ? null : (
        <header className="bg-[#1d4435] text-[#fff4df]">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 sm:px-8">
            <Link className="[font-family:Georgia,serif] text-[1.7rem] font-bold tracking-[-0.03em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff4df]" href="/">Pantry</Link>
            <AppNav />
          </div>
        </header>
      )}
      {children}
    </>
  );
}
