import { Redirect } from "expo-router";

import { useAuth } from "@/auth/session";
import ImportRecipeScreen from "@/components/ImportRecipeScreen";

export default function ImportRecipeRoute() {
  const { session } = useAuth();
  return session ? <ImportRecipeScreen session={session} /> : <Redirect href="/" />;
}
