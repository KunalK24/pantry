import { useAuth } from "@/auth/session";
import FriendsScreen from "@/components/friends/FriendsScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function FriendsRoute() {
  const { session } = useAuth();
  return session ? <FriendsScreen session={session} /> : <SignedOutRedirect />;
}
