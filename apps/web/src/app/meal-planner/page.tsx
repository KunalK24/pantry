import { Suspense } from "react";

import MealPlanner from "@/components/MealPlanner";
import SignedInShell from "@/components/SignedInShell";

export default function MealPlannerPage() {
  return (
    <SignedInShell activeSection="meal-planner">
      <div className="pantry-page">
        <header>
          <h1 className="pantry-page-title">
            Meal planner
          </h1>
        </header>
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
