import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import MealPlannerScreen from "@/components/MealPlannerScreen";

export default function MealPlannerRoute() {
  const { session } = useAuth();
  const { recipeId, handoff, day } = useLocalSearchParams<{ recipeId?: string; handoff?: string; day?: string }>();
  return session ? <MealPlannerScreen key={`${session.user.id}:${session.expiresAt}`}
    selectedRecipeId={typeof recipeId === "string" ? recipeId : undefined}
    planHandoff={typeof handoff === "string" ? handoff : undefined}
    dayRequest={typeof day === "string" ? day : undefined} session={session} /> : <Redirect href="/" />;
}
