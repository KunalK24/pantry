import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import GroceryListScreen from "../../components/GroceryListScreen";

export default function GroceryListRoute() {
  const { session } = useAuth();
  const { weekStart, recipeId, listId, handoff } = useLocalSearchParams<{ weekStart?: string; recipeId?: string; listId?: string; handoff?: string }>();
  return session ? <GroceryListScreen initialWeekStart={typeof weekStart === "string" ? weekStart : undefined}
    initialRecipeId={typeof recipeId === "string" ? recipeId : undefined}
    initialListId={typeof listId === "string" ? listId : undefined}
    key={`${session.user.id}:${weekStart ?? "current"}:${recipeId ?? ""}:${listId ?? ""}:${handoff ?? ""}`} session={session} /> : <Redirect href="/" />;
}
