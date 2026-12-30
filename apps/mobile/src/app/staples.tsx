import { useAuth } from "@/auth/session";
import SignedOutRedirect from "@/components/SignedOutRedirect";
import StaplesScreen from "@/components/StaplesScreen";

export default function StaplesRoute() {
  const { session } = useAuth();
  return session ? <StaplesScreen session={session} /> : <SignedOutRedirect />;
}
