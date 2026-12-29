import { useAuth } from "@/auth/session";
import ShareRecipesScreen from "@/components/friends/ShareRecipesScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function ShareRecipesRoute() {
  const { session } = useAuth();
  return session ? <ShareRecipesScreen session={session} /> : <SignedOutRedirect />;
}
