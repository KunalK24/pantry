import { noBankFilters } from "@pantry/shared/recipe-bank";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import BankRecipeList from "@/components/recipe-bank/BankRecipeList";
import FriendsRecipes from "@/components/friends/FriendsRecipes";
import RecipesScreen from "@/components/RecipesScreen";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import SegmentedControl from "@/components/SegmentedControl";
import { colors } from "@/theme/colors";

type Side = "mine" | "friends" | "ideas";

/** The Recipes tab: your recipe book, what friends share, or Pantry's own recipe ideas. `ideasRequest` is a time and opens the ideas. `friendsRequest` is "<friend ID or nothing>:<time>" and opens the Friends side; `mineRequest` is "all:<time>" or "shared:<time>" and opens yours. */
export default function RecipesTabScreen({ session, friendsRequest, mineRequest, ideasRequest }: { session: Session; friendsRequest?: string; mineRequest?: string; ideasRequest?: string }) {
  const [side, setSide] = useState<Side>("mine");
  // Kept here so the filters stay on while looking at another side.
  const [ideaFilters, setIdeaFilters] = useState(noBankFilters);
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

  const [handledIdeas, setHandledIdeas] = useState<string | undefined>(undefined);
  if (ideasRequest && ideasRequest !== handledIdeas) {
    setHandledIdeas(ideasRequest);
    setSide("ideas");
  }

  function changeSide(next: Side) {
    setSide(next);
    if (next !== "mine") setListStart("all");
  }

  function openAddMenu() {
    showActionMenu({ tone: "recipes", title: "Add a recipe", options: [
      { label: "Import from link, photo or text", icon: { ios: "square.and.arrow.down", android: "download", web: "download" }, onPress: () => router.push("/recipes/import") },
      { label: "Write a recipe", icon: { ios: "square.and.pencil", android: "edit_note", web: "edit_note" }, onPress: () => router.push("/recipes/new") },
    ] });
  }

  return <View style={styles.screen}>
    <ScreenHeader tone="recipes" foods={["bowl", "books"]} title="Recipe book" actions={side !== "friends"
      ? <HeaderButton icon={{ ios: "plus", android: "add", web: "add" }} label="Add a recipe" onPress={openAddMenu} primary />
      : <HeaderButton icon={{ ios: "person.2", android: "group", web: "group" }} label="Manage friends" onPress={() => router.push("/account")} />}>
      <SegmentedControl options={[{ value: "mine", label: "My recipes" }, { value: "friends", label: "Friends" }, { value: "ideas", label: "Ideas" }]} value={side} onChange={changeSide} />
    </ScreenHeader>
    {side === "mine" ? <RecipesScreen key={listStart} session={session} startShared={listStart.startsWith("shared")} /> : side === "ideas" ? <BankRecipeList filters={ideaFilters} onChangeFilters={setIdeaFilters} session={session} /> : <FriendsRecipes friendId={friendId} onOpenMine={() => setSide("mine")} onSelectFriend={setFriendId} session={session} />}
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
});
