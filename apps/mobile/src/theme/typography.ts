import { Platform } from "react-native";

// Georgia keeps the warm display titles; UI text uses the platform's own system font.
export const serifFont = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia" });
/** Recipe notes, as if jotted down in pencil. */
export const handwritingFont = Platform.select({ ios: "Bradley Hand", android: "casual", default: "cursive" });
export const sansFont = Platform.select({ ios: "System", android: "sans-serif", default: "system-ui" });
