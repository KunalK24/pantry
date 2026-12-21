import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";

import type { Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import PantryScreen, { type StockFormRequest } from "@/components/PantryScreen";
import RecipesScreen from "@/components/RecipesScreen";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import SegmentedControl from "@/components/SegmentedControl";
import { colors } from "@/theme/colors";

type View_ = "recipes" | "stock";

/** The Pantry tab: your recipes and the ingredients you have, behind one switch. */
export default function PantryTabScreen({ session }: { session: Session }) {
  const { view, add } = useLocalSearchParams<{ view?: string; add?: string }>();
  const [current, setCurrent] = useState<View_>(view === "stock" || add === "1" ? "stock" : "recipes");
  // Each list mounts on first visit and then stays, so search and scroll survive switching.
  const [visited, setVisited] = useState<Set<View_>>(() => new Set([current]));
  const [formRequest, setFormRequest] = useState<StockFormRequest | null>(null);

  const show = useCallback((next: View_) => {
    setCurrent(next);
    setVisited((seen) => seen.has(next) ? seen : new Set([...seen, next]));
  }, []);

  useFocusEffect(useCallback(() => {
    if (view !== "stock" && view !== "recipes" && add !== "1") return;
    if (add === "1") {
      show("stock");
      setFormRequest({ kind: "add", at: Date.now() });
    } else if (view === "stock" || view === "recipes") {
      show(view);
    }
    router.setParams({ view: undefined, add: undefined });
  }, [add, show, view]));

  function openAddMenu() {
    if (current === "recipes") {
      showActionMenu("Add a recipe", [
        { label: "Import from link, photo or text", onPress: () => router.push("/recipes/import") },
        { label: "Write a recipe", onPress: () => router.push("/recipes/new") },
      ]);
      return;
    }
    showActionMenu("Add to your pantry", [
      { label: "Add an item", onPress: () => setFormRequest({ kind: "add", at: Date.now() }) },
      { label: "Import from a photo", onPress: () => setFormRequest({ kind: "import", at: Date.now() }) },
    ]);
  }

  return <View style={styles.screen}>
    <ScreenHeader title="Pantry" actions={<HeaderButton icon={{ ios: "plus", android: "add", web: "add" }}
      label={current === "recipes" ? "Add a recipe" : "Add to pantry"} onPress={openAddMenu} primary />}>
      <SegmentedControl options={[{ value: "recipes", label: "Recipes" }, { value: "stock", label: "Stock" }]} value={current} onChange={show} />
    </ScreenHeader>
    {visited.has("recipes") ? <View style={[styles.pane, current !== "recipes" && styles.hidden]}><RecipesScreen session={session} /></View> : null}
    {visited.has("stock") ? <View style={[styles.pane, current !== "stock" && styles.hidden]}>
      <PantryScreen formRequest={formRequest} session={session} />
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  pane: { flex: 1 },
  hidden: { display: "none" },
});
