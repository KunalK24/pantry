import { Platform } from "react-native";

// Match the rendered web pairing: Georgia for display text and Arial for UI text.
export const serifFont = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia" });
export const sansFont = Platform.select({ ios: "Arial", android: "sans-serif", default: "Arial" });
