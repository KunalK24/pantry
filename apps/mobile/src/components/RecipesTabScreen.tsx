import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import FriendsRecipes from "@/components/friends/FriendsRecipes";
import RecipesScreen from "@/components/RecipesScreen";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import SegmentedControl from "@/components/SegmentedControl";
import { colors } from "@/theme/colors";

/** The Recipes tab: your recipe book, or what friends share. `friendsRequest` is "<friend ID or nothing>:<time>" and opens the Friends side; `mineRequest` is "all:<time>" or "shared:<time>" and opens yours. */
export default function RecipesTabScreen({ session, friendsRequest, mineRequest }: { session: Session; friendsRequest?: string; mineRequest?: string }) {
  const [side, setSide] = useState<"mine" | "friends">("mine");
  const [friendId, setFriendId] = useState<string | null>(null);
  // Handled while rendering, so the right side shows on the first frame.
  const [handledRequest, setHandledRequest] = useState<string | undefined>(undefined);
  if (friendsRequest && friendsRequest !== handledRequest) {
    setHandledRequest(friendsRequest);
    setSide("friends");
    setFriendId(friendsRequest.split(":")[0] || null);
  }
  // Also restarts your list, so it opens with the filter that was asked for.
  const [handledMine, setHandledMine] = useState<string | undefined>(undefined);
  const [listStart, setListStart] = useState("all");
  if (mineRequest && mineRequest !== handledMine) {
    setHandledMine(mineRequest);
    setSide("mine");
    setListStart(mineRequest);
  }

  function changeSide(next: "mine" | "friends") {
    setSide(next);
    if (next === "friends") setListStart("all");
  }

  function openAddMenu() {
    showActionMenu({ tone: "recipes", title: "Add a recipe", options: [
      { label: "Import from link, photo or text", icon: { ios: "square.and.arrow.down", android: "download", web: "download" }, onPress: () => router.push("/recipes/import") },
      { label: "Write a recipe", icon: { ios: "square.and.pencil", android: "edit_note", web: "edit_note" }, onPress: () => router.push("/recipes/new") },
    ] });
  }

  return <View style={styles.screen}>
    <ScreenHeader tone="recipes" foods={["bowl", "books"]} title="Recipe book" actions={side === "mine"
      ? <HeaderButton icon={{ ios: "plus", android: "add", web: "add" }} label="Add a recipe" onPress={openAddMenu} primary />
      : <HeaderButton icon={{ ios: "person.2", android: "group", web: "group" }} label="Manage friends" onPress={() => router.push("/account")} />}>
      <SegmentedControl options={[{ value: "mine", label: "My recipes" }, { value: "friends", label: "From friends" }]} value={side} onChange={changeSide} />
    </ScreenHeader>
    {side === "mine" ? <RecipesScreen key={listStart} session={session} startShared={listStart.startsWith("shared")} /> : <FriendsRecipes friendId={friendId} onOpenMine={() => setSide("mine")} onSelectFriend={setFriendId} session={session} />}
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
});
