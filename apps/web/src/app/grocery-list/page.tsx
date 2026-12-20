import { Suspense } from "react";

import GroceryList from "@/components/GroceryList";
import SignedInShell from "@/components/SignedInShell";

export default function GroceryListPage() {
  return (
    <SignedInShell activeSection="grocery-list">
      <div className="pantry-page">
        <header>
          <h1 className="pantry-page-title">
            Grocery lists
          </h1>
        </header>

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
