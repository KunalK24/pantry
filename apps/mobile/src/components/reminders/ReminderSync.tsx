import * as Notifications from "expo-notifications";
import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { onPantryChange } from "@/api/client";
import { useAuth } from "@/auth/session";
import { cancelExpiryReminders, syncExpiryReminders } from "@/reminders/expiry";
import { EXPIRY_REMINDER_PREFIX } from "@/reminders/expiry-plan";
import { useReminderPreference } from "@/reminders/preference";

/** Importing a photo saves items one by one, so wait for a pause before reading the pantry again. */
const SETTLE_MS = 2_000;
const tabPaths = ["/recipes", "/pantry", "/meal-planner", "/grocery-list"];

/** Keeps use-by reminders matching the pantry while someone is signed in, and opens Home from one. */
export default function ReminderSync() {
  const { session } = useAuth();
  const token = session?.token ?? null;
  const preference = useReminderPreference(session?.user.id ?? null);
  const pathname = usePathname();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!token || preference !== "on") {
      void cancelExpiryReminders().catch(() => undefined);
      return;
    }
    // Reminders are a nicety: a failed update is tried again when the app is next opened.
    const sync = () => void syncExpiryReminders(token).catch(() => undefined);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    sync();
    const appState = AppState.addEventListener("change", (state) => { if (state === "active") sync(); });
    const stopListening = onPantryChange(() => {
      clearTimeout(timeout);
      timeout = setTimeout(sync, SETTLE_MS);
    });
    return () => {
      clearTimeout(timeout);
      appState.remove();
      stopListening();
    };
  }, [preference, token]);

  useEffect(() => {
    if (!token || !response?.notification.request.identifier.startsWith(EXPIRY_REMINDER_PREFIX)) return;
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    // Home shows what to use and what to cook with it. Other screens may hold unsaved work, so stay there.
    if (tabPaths.includes(pathname)) router.navigate("/home");
  }, [pathname, response, token]);

  return null;
}
