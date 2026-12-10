import { Suspense } from "react";

import RecipeDetail from "@/components/RecipeDetail";
import SignedInShell from "@/components/SignedInShell";

export default async function RecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <SignedInShell activeSection="recipes">
      <Suspense fallback={<p className="mt-8 text-sm font-semibold text-[#69736b]" role="status">Loading recipe...</p>}>
        <RecipeDetail recipeId={id} />
      </Suspense>
    </SignedInShell>
  );
}
