import { Redirect } from "expo-router";

import { useAuth } from "@/auth/session";
import GuideScreen from "@/components/GuideScreen";

export default function GuideRoute() {
  const { session } = useAuth();
  return session ? <GuideScreen /> : <Redirect href="/" />;
}
