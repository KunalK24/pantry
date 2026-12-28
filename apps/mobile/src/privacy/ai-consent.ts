import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Raise the version to ask everyone again when who receives imports, or what they receive, changes.
const CONSENT_PREFIX = "pantry.mobile.ai-consent.v1.";

/** Answers given since the app opened. They still count for this visit if the device can't save them. */
const answers = new Map<string, boolean>();

/** Whether this account has allowed this device to send imports to outside AI services. */
export function hasAiConsent(userId: string): boolean {
  const answer = answers.get(userId);
  if (answer !== undefined) return answer;
  if (Platform.OS === "web") return false;
  try {
    return SecureStore.getItem(CONSENT_PREFIX + userId) === "1";
  } catch {
    return false;
  }
}

/** Saves the answer. Returns false when it only lasts until the app closes. */
export function setAiConsent(userId: string, allowed: boolean): boolean {
  answers.set(userId, allowed);
  if (Platform.OS === "web") return false;
  try {
    // An explicit "0" is saved rather than deleting, because deleting can't be done synchronously.
    SecureStore.setItem(CONSENT_PREFIX + userId, allowed ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}
