import { router } from "expo-router";
import { useEffect } from "react";

/** Closes any open sheets before showing sign-in, so sign-in is not left inside one. */
export default function SignedOutRedirect() {
  useEffect(() => {
    if (router.canDismiss()) router.dismissAll();
    router.replace("/");
  }, []);
  return null;
}
