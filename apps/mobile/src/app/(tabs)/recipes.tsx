import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import RecipesTabScreen from "@/components/RecipesTabScreen";

export default function RecipesRoute() {
  const { session } = useAuth();
  const { friends, mine } = useLocalSearchParams<{ friends?: string; mine?: string }>();
  return session ? <RecipesTabScreen friendsRequest={typeof friends === "string" ? friends : undefined} mineRequest={typeof mine === "string" ? mine : undefined} session={session} /> : <Redirect href="/" />;
}
