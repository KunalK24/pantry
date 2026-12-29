import { Suspense } from "react";

import RecipeBook from "@/components/RecipeBook";
import SignedInShell from "@/components/SignedInShell";

export default function RecipesPage() {
  return (
    <SignedInShell activeSection="recipes">
      <Suspense fallback={null}><RecipeBook /></Suspense>
    </SignedInShell>
  );
}
