import { Suspense } from "react";

import MealPlanner from "@/components/MealPlanner";
import { ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";

export default function MealPlannerPage() {
  return (
    <SignedInShell activeSection="meal-planner">
      <div className="pantry-page">
        <ShelfHeader title="Meal planner" tone="planner" />
        <div className="pantry-page-content">
          <Suspense
            fallback={
              <p
                className="pantry-loading"
                role="status"
              >
                Loading meal planner...
              </p>
            }
          >
            <MealPlanner />
          </Suspense>
        </div>
      </div>
    </SignedInShell>
  );
}
