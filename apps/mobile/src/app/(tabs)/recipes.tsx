import { Redirect, useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import RecipesTabScreen from "@/components/RecipesTabScreen";

export default function RecipesRoute() {
  const { session } = useAuth();
  const { friends, mine, ideas } = useLocalSearchParams<{ friends?: string; mine?: string; ideas?: string }>();
  return session ? <RecipesTabScreen ideasRequest={typeof ideas === "string" ? ideas : undefined} friendsRequest={typeof friends === "string" ? friends : undefined} mineRequest={typeof mine === "string" ? mine : undefined} session={session} /> : <Redirect href="/" />;
}
