import Link from "next/link";

import PantryItemForm from "@/components/PantryItemForm";
import SignedInShell from "@/components/SignedInShell";

export default function NewPantryItemPage() {
  return (
    <SignedInShell activeSection="pantry">
      <div className="pantry-page pantry-page-form">
        <header className="mb-6">
          <Link
            className="inline-flex rounded-lg text-sm font-bold text-[#35644f] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
            href="/pantry"
          >
            Back to pantry
          </Link>
          <h1 className="pantry-page-title mt-3">
            Add ingredient
          </h1>
        </header>
        <div className="rounded-2xl border border-[#ded9cf] bg-white p-5 shadow-[0_18px_50px_rgba(42,48,38,0.08)] sm:p-7">
          <PantryItemForm />
        </div>
      </div>
    </SignedInShell>
  );
}
