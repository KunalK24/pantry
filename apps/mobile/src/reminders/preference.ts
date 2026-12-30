import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

const PREFERENCE_PREFIX = "pantry.mobile.expiry-reminders.v1.";

/** Null until this account answers on this phone. */
export type ReminderPreference = "on" | "off" | null;

const preferences = new Map<string, ReminderPreference>();
const listeners = new Set<() => void>();

function readPreference(userId: string): ReminderPreference {
  const known = preferences.get(userId);
  if (known !== undefined) return known;
  let stored: string | null = null;
  if (Platform.OS !== "web") {
    try { stored = SecureStore.getItem(PREFERENCE_PREFIX + userId); } catch { /* Ask again rather than guess. */ }
  }
  const preference = stored === "on" || stored === "off" ? stored : null;
  preferences.set(userId, preference);
  return preference;
}

export function setReminderPreference(userId: string, preference: "on" | "off") {
  preferences.set(userId, preference);
  if (Platform.OS !== "web") {
    try { SecureStore.setItem(PREFERENCE_PREFIX + userId, preference); } catch { /* It still counts until the app closes. */ }
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useReminderPreference(userId: string | null): ReminderPreference {
  return useSyncExternalStore(subscribe, () => userId ? readPreference(userId) : null);
}
