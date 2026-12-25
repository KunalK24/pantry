import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import RecipesScreen from "@/components/RecipesScreen";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { colors } from "@/theme/colors";

/** The Recipes tab: your recipe book. */
export default function RecipesTabScreen({ session }: { session: Session }) {
  function openAddMenu() {
    showActionMenu("Add a recipe", [
      { label: "Import from link, photo or text", onPress: () => router.push("/recipes/import") },
      { label: "Write a recipe", onPress: () => router.push("/recipes/new") },
    ]);
  }

  return <View style={styles.screen}>
    <ScreenHeader tone="recipes" foods={["bowl", "books"]} title="Recipe book" actions={<HeaderButton icon={{ ios: "plus", android: "add", web: "add" }}
      label="Add a recipe" onPress={openAddMenu} primary />} />
    <RecipesScreen session={session} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
});
