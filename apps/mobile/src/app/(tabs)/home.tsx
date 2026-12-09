import { Redirect } from "expo-router";

import { useAuth } from "@/auth/session";
import HomeScreen from "@/components/HomeScreen";

export default function HomeRoute() {
  const { session } = useAuth();
  return session ? <HomeScreen session={session} /> : <Redirect href="/" />;
}
