import { Redirect } from "expo-router";

import { useAuth } from "@/auth/session";
import SignUpScreen from "@/components/SignUpScreen";

export default function SignUpRoute() {
  const { session } = useAuth();
  return session ? <Redirect href="/add-photo" /> : <SignUpScreen />;
}
