import type { Metadata } from "next";
import Link from "next/link";

import AuthShelf from "@/components/AuthShelf";

export const metadata: Metadata = { title: "Page not found | Pantry" };

export default function NotFound() {
  return (
    <AuthShelf>
      <div className="rounded-[1.75rem] bg-white p-6 sm:p-8">
        <h1 className="[font-family:Georgia,serif] text-3xl font-bold leading-tight tracking-[-0.03em]">Page not found</h1>
        <p className="mt-3 text-base leading-7 text-[#4e5c52]">This page may have moved, or the link may be wrong.</p>
        <Link className="pantry-button-primary mt-5" href="/">Go to Pantry</Link>
      </div>
    </AuthShelf>
  );
}
