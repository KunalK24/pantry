import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import GroceryListScreen from "../../components/GroceryListScreen";

export default function GroceryListRoute() {
  const { session } = useAuth();
  const { weekStart } = useLocalSearchParams<{ weekStart?: string }>();
  return session ? <GroceryListScreen initialWeekStart={typeof weekStart === "string" ? weekStart : undefined}
    key={`${session.user.id}:${weekStart ?? "current"}`} session={session} /> : <Redirect href="/" />;
}
