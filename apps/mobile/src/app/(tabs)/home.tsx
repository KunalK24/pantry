import { Redirect, router } from "expo-router";
import { useEffect } from "react";

import { useAuth } from "@/auth/session";
import HomeScreen from "@/components/HomeScreen";
import { shouldOpenGuide } from "@/guide/progress";

export default function HomeRoute() {
  const { session } = useAuth();
  const userId = session?.user.id;

  useEffect(() => {
    if (userId && shouldOpenGuide(userId)) router.push("/guide");
  }, [userId]);

  return session ? <HomeScreen session={session} /> : <Redirect href="/" />;
}
