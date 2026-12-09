import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef } from "react";

import { useAuth } from "@/auth/session";
import RecipesScreen from "@/components/RecipesScreen";

export default function RecipesRoute() {
  const { session } = useAuth();
  const navigation = useRouter();
  const { planRecipeId, planHandoff } = useLocalSearchParams<{ planRecipeId?: string; planHandoff?: string }>();
  const consumedHandoff = useRef<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!session || typeof planRecipeId !== "string" || typeof planHandoff !== "string" ||
      consumedHandoff.current === planHandoff) return;
    consumedHandoff.current = planHandoff;
    navigation.setParams({ planRecipeId: undefined, planHandoff: undefined });
    navigation.navigate({ pathname: "/meal-planner", params: { recipeId: planRecipeId, handoff: planHandoff } });
  }, [navigation, planHandoff, planRecipeId, session]));

  return session ? <RecipesScreen session={session} /> : <Redirect href="/" />;
}
