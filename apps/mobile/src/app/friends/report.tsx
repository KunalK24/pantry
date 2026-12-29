import { useLocalSearchParams } from "expo-router";

import { useAuth } from "@/auth/session";
import ReportScreen from "@/components/friends/ReportScreen";
import SignedOutRedirect from "@/components/SignedOutRedirect";

export default function ReportRoute() {
  const { session } = useAuth();
  const { recipeId, friendId = "", name = "This person" } = useLocalSearchParams<{ recipeId?: string; friendId?: string; name?: string }>();
  return session ? <ReportScreen target={recipeId ? { recipeId } : { friendId }} personName={name} session={session} /> : <SignedOutRedirect />;
}
