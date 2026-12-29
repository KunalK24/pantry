import { useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import FriendScreen from "@/components/friends/FriendScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function FriendRoute() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  return session ? <FriendScreen friendId={id} key={id} session={session} /> : <SignedOutRedirect />;
}
