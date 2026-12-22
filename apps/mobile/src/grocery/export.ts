import { groceryShareText, type GroceryList } from "@pantry/shared/grocery";
import { Alert, Share } from "react-native";

/** Opens the share sheet with what is left to buy as plain text, so it can go straight to Notes, Messages or another app. */
export async function shareChecklist(list: GroceryList) {
  try {
    await Share.share({ title: list.name, message: groceryShareText(list.name, list.items) });
  } catch {
    Alert.alert("Unable to share list", "Please try again.");
  }
}
