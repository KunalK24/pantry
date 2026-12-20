import { groceryChecklistMarkdown, type GroceryList, type GroceryListSummary } from "@pantry/shared/grocery";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, Platform, Pressable, Text, View } from "react-native";

import { styles } from "@/components/grocery/styles";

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

function confirmExport(list: GroceryList) {
  Alert.alert(
    "Import checklist into Notes",
    "In the share sheet, choose Save to Files (scroll down if needed). Then open Files, touch and hold the saved file, and choose Share → Notes. Markdown checklist import requires iOS 26 or later.",
    [
      { text: "Cancel", style: "cancel" },
      { text: "Open share sheet", onPress: () => void exportChecklist(list) },
    ],
  );
}

/** Names the open list, and shows the others to switch to. */
export default function GroceryListHeader({ list, lists, loading, disabled, emptyHint, onOpen, onCreate, onRename }: {
  list: GroceryList | null;
  lists: GroceryListSummary[];
  loading: boolean;
  disabled: boolean;
  /** Shown above the lists while none is open. */
  emptyHint?: string;
  onOpen: (id: string) => Promise<boolean>;
  onCreate: () => void;
  onRename: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const others = lists.filter((entry) => entry.id !== list?.id);
  const cannotExport = disabled || loading || !list?.items.some((item) => !item.dismissed);

  return <>
    <View style={styles.listHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose grocery list" accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)} style={styles.listPicker}>
        <Text style={styles.listPickerLabel}>CURRENT LIST</Text>
        <View style={styles.listPickerNameRow}>
          <Text numberOfLines={1} style={styles.listPickerName}>{list?.name ?? "Choose a list"}</Text>
          <Text style={[styles.chevron, expanded && styles.expandedChevron]}>›</Text>
        </View>
      </Pressable>
      {list ? <Pressable accessibilityRole="button" accessibilityLabel="Rename list" disabled={disabled}
        onPress={() => { setExpanded(false); onRename(); }} style={styles.optionsButton}>
        <SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} tintColor="#35644f" size={22} />
      </Pressable> : null}
      {list && Platform.OS === "ios" ? <Pressable accessibilityRole="button" accessibilityLabel="Export checklist file for Notes" disabled={cannotExport}
        onPress={() => confirmExport(list)} style={[styles.optionsButton, cannotExport && styles.disabled]}>
        <SymbolView name="square.and.arrow.up" tintColor="#35644f" size={22} />
      </Pressable> : null}
    </View>
    {expanded || (!list && !loading) ? <View style={styles.panel}>
      <Text style={styles.panelTitle}>Your lists</Text>
      {!list && emptyHint ? <Text style={styles.muted}>{emptyHint}</Text> : null}
      {others.map((entry) => (
        <Pressable key={entry.id} accessibilityRole="button" disabled={disabled || loading}
          onPress={() => { void onOpen(entry.id).then((opened) => { if (opened) setExpanded(false); }); }} style={styles.listRow}>
          <Text style={styles.listName}>{entry.name}</Text>
        </Pressable>
      ))}
      {others.length === 0 ? <Text style={styles.muted}>{list ? "No other lists yet." : "Create a list to start shopping."}</Text> : null}
      <Pressable accessibilityRole="button" disabled={disabled || loading} onPress={() => { setExpanded(false); onCreate(); }} style={styles.action}>
        <Text style={styles.actionText}>Create list</Text>
      </Pressable>
    </View> : null}
  </>;
}
