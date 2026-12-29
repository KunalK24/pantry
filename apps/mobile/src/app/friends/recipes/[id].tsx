import { useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import FriendRecipeScreen from "@/components/friends/FriendRecipeScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function FriendRecipeRoute() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  return session ? <FriendRecipeScreen id={id} key={id} session={session} /> : <SignedOutRedirect />;
}
