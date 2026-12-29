import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

import { ApiError, deleteNoContent, postNoContent } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import FriendRecipeList from "@/components/friends/FriendRecipeList";
import { FriendAvatar } from "@/components/ProfileAvatar";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { useFriends } from "@/friends/useFriends";
import { leaveFriendsScreen } from "@/navigation/back";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** One friend's shared recipes, and the choices about that friend. */
export default function FriendScreen({ friendId, session }: { friendId: string; session: Session }) {
  const { clearSession } = useAuth();
  const { data, error, reload } = useFriends(session.token);
  const [ending, setEnding] = useState(false);
  const friend = data?.friends.find(({ id }) => id === friendId);

  async function endFriendship(kind: "remove" | "block") {
    setEnding(true);
    try {
      await (kind === "remove" ? deleteNoContent(`/api/friends/${encodeURIComponent(friendId)}`, session.token)
        : postNoContent(`/api/friends/blocks/${encodeURIComponent(friendId)}`, session.token));
      leaveFriendsScreen();
    } catch (caught) {
      setEnding(false);
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert(kind === "remove" ? "Couldn’t remove friend" : "Couldn’t block", caught instanceof Error ? caught.message : "Try again in a moment.");
    }
  }

  function openMenu(name: string) {
    showActionMenu(name, [
      { label: "Remove friend", onPress: () => Alert.alert(`Remove ${name}?`, "You stop seeing each other’s recipes. Saved copies stay.", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => void endFriendship("remove") },
      ]) },
      { label: `Report ${name}`, onPress: () => router.push({ pathname: "/friends/report", params: { friendId, name } }) },
      { label: `Block ${name}`, destructive: true, onPress: () => Alert.alert(`Block ${name}?`, "You stop seeing each other’s recipes, and neither of you can add the other again unless you unblock them. Saved copies stay.", [
        { text: "Cancel", style: "cancel" },
        { text: "Block", style: "destructive", onPress: () => void endFriendship("block") },
      ]) },
    ]);
  }

  return <View style={styles.screen}>
    <Stack.Screen options={{ statusBarStyle: "light" }} />
    <ScreenHeader tone="recipes" foods={["books"]} title={friend?.name ?? "Friend"} onBack={leaveFriendsScreen} actions={friend ?
      <HeaderButton icon={{ ios: "ellipsis", android: "more_horiz", web: "more_horiz" }} label={`More about ${friend.name}`} disabled={ending} onPress={() => openMenu(friend.name)} /> : undefined} />
    {friend ? <FriendRecipeList session={session} friendId={friendId} onRefresh={reload} emptyBody={`Recipes ${friend.name} chooses to share will show up here.`} header={
      <View style={styles.about}>
        <FriendAvatar friend={friend} token={session.token} size={62} />
        <Text style={styles.count}>{friend.recipeCount === 0 ? "No recipes shared with you yet" : `${friend.recipeCount} ${friend.recipeCount === 1 ? "recipe" : "recipes"} shared with you`}</Text>
      </View>} />
      : <View style={styles.message}>
        {data ? <Text style={styles.count}>This person isn’t in your friends list.</Text>
          : error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : <ActivityIndicator accessibilityLabel="Loading friend" color={colors.primary} />}
      </View>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  about: { alignItems: "center", flexDirection: "row", gap: 14 },
  count: { color: colors.textMuted, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600", lineHeight: 22 },
  message: { padding: 24 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
