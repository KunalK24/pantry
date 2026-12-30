import type { FriendsResponse } from "@pantry/shared/friends";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, deleteNoContent, postNoContent } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import { FriendAvatar } from "@/components/ProfileAvatar";
import { useFriends } from "@/friends/useFriends";
import { openFriendsRecipes, openMyRecipes } from "@/navigation/friends";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

function LinkRow({ label, detail, onPress }: { label: string; detail?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={[label, detail].filter(Boolean).join(", ")} onPress={onPress} style={({ pressed }) => [styles.row, styles.divider, pressed && styles.pressed]}>
    <View style={styles.grow}>
      <Text style={styles.rowText}>{label}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </View>
    <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.textMuted} size={13} weight="semibold" />
  </Pressable>;
}

/** Who your friends are, and what they can see. Their recipes are in the Recipes tab. */
export default function AccountFriends({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const { data, error, reload } = useFriends(session.token);
  const [changing, setChanging] = useState(false);

  async function change(failedTitle: string, work: () => Promise<unknown>) {
    setChanging(true);
    try {
      await work();
      await reload();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert(failedTitle, caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      setChanging(false);
    }
  }

  function openMenu({ id, name }: FriendsResponse["friends"][number]) {
    const path = encodeURIComponent(id);
    showActionMenu({ tone: "home", title: name, options: [
      { label: "Remove friend", icon: { ios: "person.badge.minus", android: "person_remove", web: "person_remove" }, onPress: () => Alert.alert(`Remove ${name}?`, "You stop seeing each other’s recipes. Saved copies stay.", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => void change("Couldn’t remove friend", () => deleteNoContent(`/api/friends/${path}`, session.token)) },
      ]) },
      { label: `Report ${name}`, icon: { ios: "flag", android: "flag", web: "flag" }, onPress: () => router.push({ pathname: "/friends/report", params: { friendId: id, name } }) },
      { label: `Block ${name}`, icon: { ios: "hand.raised", android: "block", web: "block" }, destructive: true, onPress: () => Alert.alert(`Block ${name}?`, "You stop seeing each other’s recipes, and neither of you can add the other again unless you unblock them. Saved copies stay.", [
        { text: "Cancel", style: "cancel" },
        { text: "Block", style: "destructive", onPress: () => void change("Couldn’t block", () => postNoContent(`/api/friends/blocks/${path}`, session.token)) },
      ]) },
    ] });
  }

  function openBlocked(people: FriendsResponse["blocked"]) {
    showActionMenu({ tone: "home", title: "Unblock someone?", subtitle: "Either of you can then send an invite again.", options: people.map(({ id, name }) => ({
      label: `Unblock ${name}`, onPress: () => void change("Couldn’t unblock", () => deleteNoContent(`/api/friends/blocks/${encodeURIComponent(id)}`, session.token)),
    })) });
  }

  return <View style={styles.section}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>Friends</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a friend" hitSlop={6} onPress={() => router.push("/friends/new")} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
        <Text maxFontSizeMultiplier={1.4} style={styles.addText}>Add</Text>
      </Pressable>
    </View>
    <View style={styles.card}>
      {!data ? <View style={styles.row}>{error ? <Text accessibilityRole="alert" style={[styles.detail, styles.grow]}>{error}</Text> : <ActivityIndicator accessibilityLabel="Loading friends" color={colors.primary} />}</View>
        : data.friends.length === 0 ? <View style={styles.row}><Text style={[styles.detail, styles.grow]}>Add someone you know to swap recipes.</Text></View> : null}
      {data?.friends.map((friend, index) => {
        const shared = friend.recipeCount === 0 ? "Nothing shared yet" : `${friend.recipeCount} ${friend.recipeCount === 1 ? "recipe" : "recipes"} shared`;
        return <View key={friend.id} style={[styles.row, index > 0 && styles.divider]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${friend.name}, ${shared}`} accessibilityHint="Shows their recipes." onPress={() => openFriendsRecipes(friend.id)}
            style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
            <FriendAvatar friend={friend} token={session.token} size={38} />
            <View style={styles.grow}>
              <Text numberOfLines={1} style={styles.rowText}>{friend.name}</Text>
              <Text style={styles.detail}>{shared}</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Manage ${friend.name}`} disabled={changing} hitSlop={4} onPress={() => openMenu(friend)} style={({ pressed }) => [styles.more, (pressed || changing) && styles.pressed]}>
            <SymbolView name={{ ios: "ellipsis", android: "more_horiz", web: "more_horiz" }} tintColor={colors.primary} size={18} weight="semibold" />
          </Pressable>
        </View>;
      })}
      {data ? <LinkRow label="Recipes you share" detail={data.sharedCount === 0 ? "Friends can’t see any yet. Open a recipe to share it." : `Friends can see ${data.sharedCount}`} onPress={() => openMyRecipes(data.sharedCount === 0 ? "all" : "shared")} /> : null}
      {data?.blocked.length ? <LinkRow label={`Blocked people (${data.blocked.length})`} onPress={() => openBlocked(data.blocked)} /> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingLeft: 4 },
  title: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", letterSpacing: -0.3 },
  add: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, paddingHorizontal: 16 },
  addText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  card: { backgroundColor: colors.surface, borderRadius: 20, paddingLeft: 14 },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 56, paddingRight: 14, paddingVertical: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  person: { alignItems: "center", flex: 1, flexDirection: "row", gap: 12 },
  grow: { flex: 1 },
  rowText: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "500" },
  detail: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  more: { alignItems: "center", height: 40, justifyContent: "center", width: 36 },
  pressed: { opacity: 0.6 },
});
