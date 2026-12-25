import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const SEEN_PREFIX = "pantry.mobile.guide-seen.v1.";

/** Where the guide opens next. Leaving a step to try it moves this on, so coming back continues from there. */
let nextStep = 0;

export const guideProgress = {
  get: () => nextStep,
  set: (step: number) => { nextStep = step; },
};

/** True once per account on this device, so the guide opens by itself only the first time. */
export function shouldOpenGuide(userId: string): boolean {
  if (Platform.OS === "web") return false;
  try {
    const key = SEEN_PREFIX + userId;
    if (SecureStore.getItem(key)) return false;
    SecureStore.setItem(key, "1");
    return true;
  } catch {
    // Without storage it would open every time, so leave it to the help button.
    return false;
  }
}
