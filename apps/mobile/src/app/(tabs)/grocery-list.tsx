import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import GroceryListScreen from "../../components/GroceryListScreen";

export default function GroceryListRoute() {
  const { session } = useAuth();
  const { weekStart, recipeId, handoff } = useLocalSearchParams<{ weekStart?: string; recipeId?: string; handoff?: string }>();
  return session ? <GroceryListScreen initialWeekStart={typeof weekStart === "string" ? weekStart : undefined}
    initialRecipeId={typeof recipeId === "string" ? recipeId : undefined}
    key={`${session.user.id}:${weekStart ?? "current"}:${recipeId ?? ""}:${handoff ?? ""}`} session={session} /> : <Redirect href="/" />;
}
