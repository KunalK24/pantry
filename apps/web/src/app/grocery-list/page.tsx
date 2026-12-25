import { Suspense } from "react";

import GroceryList from "@/components/GroceryList";
import { ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";

export default function GroceryListPage() {
  return (
    <SignedInShell activeSection="grocery-list">
      <div className="pantry-page">
        <ShelfHeader title="Grocery lists" tone="groceries" />

        <div className="pantry-page-content">
          <Suspense
            fallback={
              <p
                className="pantry-loading"
                role="status"
              >
                Loading grocery list...
              </p>
            }
          >
            <GroceryList />
          </Suspense>
        </div>
      </div>
    </SignedInShell>
  );
}
