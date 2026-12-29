import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const key = (userId: string) => `pantry.mobile.profile-asked.v1.${userId}`;

/** Whether this device has already asked an account without a name to add one. */
export function wasAskedForProfile(userId: string): boolean {
  if (Platform.OS === "web") return true;
  try {
    return SecureStore.getItem(key(userId)) !== null;
  } catch {
    // Without storage it would ask at every launch, so it doesn't ask at all.
    return true;
  }
}

export function markAskedForProfile(userId: string) {
  try {
    SecureStore.setItem(key(userId), "1");
  } catch { /* It may ask once more next time. */ }
}
