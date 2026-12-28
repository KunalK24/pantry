import { Alert, Linking } from "react-native";

import { getApiBaseUrl } from "@/config";

/** Opens a page of the Pantry website in the browser. */
export async function openLegalPage(path: "/privacy" | "/terms" | "/support") {
  try {
    await Linking.openURL(`${getApiBaseUrl()}${path}`);
  } catch {
    Alert.alert("Couldn’t open the page", "Check your connection and try again.");
  }
}
