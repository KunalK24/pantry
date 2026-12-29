import { useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import AcceptInviteScreen from "@/components/friends/AcceptInviteScreen";

/** Opened by pantry://friends/invite?token=… from the invite page, signed in or not. */
export default function AcceptInviteRoute() {
  const { session } = useAuth();
  const { token } = useLocalSearchParams<{ token?: string }>();
  return <AcceptInviteScreen key={token} token={token ?? ""} session={session} />;
}
