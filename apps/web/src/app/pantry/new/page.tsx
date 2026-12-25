import Link from "next/link";

import PantryItemForm from "@/components/PantryItemForm";
import { ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";

export default function NewPantryItemPage() {
  return (
    <SignedInShell activeSection="pantry">
      <div className="pantry-page pantry-page-form">
        <ShelfHeader title="Add ingredient" tone="pantry">
          <Link className="mt-3 inline-flex rounded-lg text-sm max-sm:-mb-2 max-sm:mt-1 max-sm:py-2 font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2" href="/pantry">
            Back to pantry
          </Link>
        </ShelfHeader>
        <div className="pantry-page-content rounded-[1.75rem] border border-[#ded9cf] bg-white p-5 sm:p-7">
          <PantryItemForm hideIntro />
        </div>
      </div>
    </SignedInShell>
  );
}
