import { Redirect } from "expo-router";

import { useAuth } from "@/auth/session";
import PantryTabScreen from "@/components/PantryTabScreen";

export default function PantryRoute() {
  const { session } = useAuth();
  return session ? <PantryTabScreen session={session} /> : <Redirect href="/" />;
}
