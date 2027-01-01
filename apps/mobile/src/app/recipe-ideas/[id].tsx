import { useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import BankRecipeScreen from "@/components/recipe-bank/BankRecipeScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function RecipeIdeaRoute() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  return session ? <BankRecipeScreen id={id} key={id} session={session} /> : <SignedOutRedirect />;
}
