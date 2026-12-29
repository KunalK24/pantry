import { router } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import type { Session } from "@/auth/session";
import { useTabBarSpace } from "@/components/FloatingTabBar";
import FriendRecipeList from "@/components/friends/FriendRecipeList";
import FriendTile, { AddFriendTile, EveryoneTile } from "@/components/friends/FriendTile";
import { EmptyShelf } from "@/components/Shelf";
import { FormButton } from "@/components/ui/form";
import { useFriends } from "@/friends/useFriends";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** The Friends side of the Recipes tab: everything friends share, or one friend's recipes. People are managed in Account. */
export default function FriendsRecipes({ session, friendId, onSelectFriend, onOpenMine }: { session: Session; onOpenMine: () => void; friendId: string | null; onSelectFriend: (id: string | null) => void }) {
  const bottomSpace = useTabBarSpace();
  const { data, error, reload } = useFriends(session.token);
  const friend = data?.friends.find(({ id }) => id === friendId);
  const openAdd = () => router.push("/friends/new");

  if (!data?.friends.length) {
    return <ScrollView contentContainerStyle={[styles.empty, { paddingBottom: bottomSpace }]}>
      {data ? <EmptyShelf foods={["bowl", "bread", "basil"]} title="Cook from each other’s recipes" body="Add someone you know. You’ll each see only the recipes the other chooses to share.">
        <View style={styles.emptyAction}><FormButton label="Add a friend" onPress={openAdd} /></View>
      </EmptyShelf> : error ? <View style={styles.failed}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        <FormButton label="Try again" variant="secondary" onPress={() => void reload()} />
      </View> : <ActivityIndicator accessibilityLabel="Loading friends" color={colors.primary} />}
    </ScrollView>;
  }
  return <FriendRecipeList session={session} friendId={friend?.id} onRefresh={reload}
    emptyBody={friend ? `Recipes ${friend.name} chooses to share will show up here.` : "Recipes your friends choose to share will show up here."} header={<>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.people} contentContainerStyle={styles.peopleContent}>
        <EveryoneTile isSelected={!friend} onPress={() => onSelectFriend(null)} />
        {data.friends.map((person) => <FriendTile key={person.id} friend={person} isSelected={person.id === friend?.id} token={session.token} onPress={() => onSelectFriend(person.id)} />)}
        <AddFriendTile onPress={openAdd} />
      </ScrollView>
      {data.sharedCount === 0 ? <View style={styles.nudge}>
        <Text style={styles.nudgeText}>Your friends can’t see any of your recipes yet. Open one and turn on “Share with friends”.</Text>
        <FormButton label="Open my recipes" onPress={onOpenMine} />
      </View> : null}
    </>} />;
}

const styles = StyleSheet.create({
  people: { marginHorizontal: -20 },
  peopleContent: { gap: 6, paddingHorizontal: 14, paddingTop: 4 },
  nudge: { backgroundColor: colors.sage, borderRadius: 24, gap: 12, padding: 16 },
  nudgeText: { color: "#34463a", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  empty: { gap: 18, padding: 20 },
  emptyAction: { marginTop: 10 },
  failed: { gap: 12 },
  error: { color: colors.danger, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
