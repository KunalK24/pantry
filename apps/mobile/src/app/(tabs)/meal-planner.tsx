import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import MealPlannerScreen from "@/components/MealPlannerScreen";

export default function MealPlannerRoute() {
  const { session } = useAuth();
  const { recipeId, handoff } = useLocalSearchParams<{ recipeId?: string; handoff?: string }>();
  return session ? <MealPlannerScreen key={`${session.user.id}:${session.expiresAt}`}
    selectedRecipeId={typeof recipeId === "string" ? recipeId : undefined}
    planHandoff={typeof handoff === "string" ? handoff : undefined} session={session} /> : <Redirect href="/" />;
}
