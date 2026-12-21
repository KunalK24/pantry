import { groceryChecklistMarkdown, type GroceryList } from "@pantry/shared/grocery";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Alert } from "react-native";

async function exportChecklist(list: GroceryList) {
  try {
    if (!await Sharing.isAvailableAsync()) {
      Alert.alert("Sharing unavailable", "This device cannot share files to Notes.");
      return;
    }
    const file = new File(Paths.cache, `pantry-grocery-list-${Date.now()}.md`);
    file.create();
    file.write(groceryChecklistMarkdown(list.name, list.items.filter((item) => !item.dismissed)));
    await Sharing.shareAsync(file.uri);
  } catch {
    Alert.alert("Unable to export checklist", "Please try again.");
  }
}

/** Explains how to get the checklist into Notes, then opens the share sheet. */
export function confirmExport(list: GroceryList) {
  Alert.alert(
    "Import checklist into Notes",
    "In the share sheet, choose Save to Files (scroll down if needed). Then open Files, touch and hold the saved file, and choose Share → Notes. Markdown checklist import requires iOS 26 or later.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Open share sheet", onPress: () => void exportChecklist(list) },
    ],
  );
}
