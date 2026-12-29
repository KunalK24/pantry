import { useAuth } from "@/auth/session";
import AddFriendScreen from "@/components/friends/AddFriendScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function AddFriendRoute() {
  const { session } = useAuth();
  return session ? <AddFriendScreen session={session} /> : <SignedOutRedirect />;
}
