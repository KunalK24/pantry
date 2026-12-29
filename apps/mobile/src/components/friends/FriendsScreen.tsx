import type { FriendsResponse } from "@pantry/shared/friends";
import { router, Stack } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, deleteNoContent } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import FriendRecipeList from "@/components/friends/FriendRecipeList";
import { FriendAvatar } from "@/components/ProfileAvatar";
import ScreenHeader, { HeaderButton } from "@/components/ScreenHeader";
import { EmptyShelf } from "@/components/Shelf";
import { FormButton } from "@/components/ui/form";
import { useFriends } from "@/friends/useFriends";
import { leaveFriendsScreen } from "@/navigation/back";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

export default function FriendsScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const insets = useSafeAreaInsets();
  const { data, error, reload } = useFriends(session.token);
  const hasFriends = Boolean(data?.friends.length);
  const openInvite = () => router.push("/friends/new");

  async function unblock(id: string) {
    try {
      await deleteNoContent(`/api/friends/blocks/${encodeURIComponent(id)}`, session.token);
      await reload();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Couldn’t unblock", caught instanceof Error ? caught.message : "Try again in a moment.");
    }
  }

  function openBlocked(people: FriendsResponse["blocked"]) {
    showActionMenu("Unblock someone? Either of you can then send an invite again.",
      people.map(({ id, name }) => ({ label: `Unblock ${name}`, onPress: () => void unblock(id) })));
  }

  const blockedLink = data?.blocked.length ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => openBlocked(data.blocked)}>
    <Text style={styles.link}>Blocked people ({data.blocked.length})</Text>
  </Pressable> : null;

  return <View style={styles.screen}>
    <Stack.Screen options={{ statusBarStyle: "light" }} />
    <ScreenHeader tone="recipes" foods={["bread", "jar"]} title="Friends" onBack={leaveFriendsScreen} actions={hasFriends ? <>
      <HeaderButton icon={{ ios: "book", android: "menu_book", web: "menu_book" }} label="Choose what you share" onPress={() => router.push("/friends/share")} />
      <HeaderButton icon={{ ios: "person.badge.plus", android: "person_add", web: "person_add" }} label="Invite a friend" onPress={openInvite} primary />
    </> : undefined} />
    {data && hasFriends ? <FriendRecipeList session={session} onRefresh={reload} emptyBody="Recipes your friends choose to share will show up here." header={<>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.people} contentContainerStyle={styles.peopleContent}>
        {data.friends.map((friend) => <Pressable key={friend.id} accessibilityRole="button"
          accessibilityLabel={`${friend.name}, ${friend.recipeCount} ${friend.recipeCount === 1 ? "recipe" : "recipes"} shared`}
          onPress={() => router.push({ pathname: "/friends/[id]", params: { id: friend.id } })} style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
          <FriendAvatar friend={friend} token={session.token} size={62} />
          <Text numberOfLines={2} style={styles.personName}>{friend.name}</Text>
        </Pressable>)}
      </ScrollView>
      {data.sharedCount === 0 ? <View style={styles.nudge}>
        <Text style={styles.nudgeText}>Your friends can’t see any of your recipes yet.</Text>
        <FormButton label="Pick a few to share" onPress={() => router.push("/friends/share")} />
      </View> : null}
      {blockedLink}
    </>} /> : <ScrollView contentContainerStyle={[styles.empty, { paddingBottom: insets.bottom + 28 }]}>
      {data ? <EmptyShelf foods={["bowl", "bread", "basil"]} title="Cook from each other’s recipes" body="Invite someone you know. You’ll each see only the recipes the other chooses to share.">
        <View style={styles.emptyAction}><FormButton label="Invite a friend" onPress={openInvite} /></View>
      </EmptyShelf> : error ? <View style={styles.failed}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <FormButton label="Try again" variant="secondary" onPress={() => void reload()} />
      </View> : <ActivityIndicator accessibilityLabel="Loading friends" color={colors.primary} />}
      {blockedLink}
    </ScrollView>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  people: { marginHorizontal: -20 },
  peopleContent: { gap: 6, paddingHorizontal: 14 },
  person: { alignItems: "center", gap: 6, width: 82 },
  personName: { color: colors.text, fontFamily: sansFont, fontSize: 13, fontWeight: "700", textAlign: "center" },
  pressed: { opacity: 0.7 },
  nudge: { backgroundColor: colors.sage, borderRadius: 24, gap: 12, padding: 16 },
  nudgeText: { color: "#34463a", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  link: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700", paddingVertical: 4 },
  empty: { gap: 18, padding: 20 },
  emptyAction: { marginTop: 10 },
  failed: { gap: 12 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
