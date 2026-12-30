import { receiptText } from "@pantry/shared/receipt";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";

import type { Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import PantryScreen, { type StockFormRequest } from "@/components/PantryScreen";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { colors } from "@/theme/colors";

/** The Pantry tab: the ingredients you have on hand. */
export default function PantryTabScreen({ session }: { session: Session }) {
  const { add } = useLocalSearchParams<{ add?: string }>();
  const [formRequest, setFormRequest] = useState<StockFormRequest | null>(null);

  // Other screens can open the add form here with ?add=1.
  useFocusEffect(useCallback(() => {
    if (add !== "1") return;
    setFormRequest({ kind: "add", at: Date.now() });
    router.setParams({ add: undefined });
  }, [add]));

  function openAddMenu() {
    showActionMenu({ tone: "pantry", title: "Add to your pantry", options: [
      { label: "Add an item", icon: { ios: "square.and.pencil", android: "edit_note", web: "edit_note" }, onPress: () => setFormRequest({ kind: "add", at: Date.now() }) },
      { label: receiptText.title, icon: { ios: "doc.text.viewfinder", android: "document_scanner", web: "document_scanner" }, onPress: () => setFormRequest({ kind: "receipt", at: Date.now() }) },
      { label: "Import from a photo", icon: { ios: "camera", android: "photo_camera", web: "photo_camera" }, onPress: () => setFormRequest({ kind: "import", at: Date.now() }) },
    ] });
  }

  return <View style={styles.screen}>
    <ScreenHeader tone="pantry" foods={["beans", "tomatoCan", "oil"]} title="Pantry" actions={<>
      <HeaderButton icon={{ ios: "checklist", android: "checklist", web: "checklist" }} label="Staples" onPress={() => router.push("/staples")} />
      <HeaderButton icon={{ ios: "plus", android: "add", web: "add" }} label="Add to pantry" onPress={openAddMenu} primary />
    </>} />
    <PantryScreen formRequest={formRequest} session={session} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
});
