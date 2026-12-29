import { useAuth } from "@/auth/session";
import InviteFriendScreen from "@/components/friends/InviteFriendScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function InviteFriendRoute() {
  const { session } = useAuth();
  return session ? <InviteFriendScreen session={session} /> : <SignedOutRedirect />;
}
