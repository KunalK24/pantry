import { Redirect } from "expo-router";

import { useAuth } from "@/auth/session";
import RecipesTabScreen from "@/components/RecipesTabScreen";

export default function RecipesRoute() {
  const { session } = useAuth();
  return session ? <RecipesTabScreen session={session} /> : <Redirect href="/" />;
}
