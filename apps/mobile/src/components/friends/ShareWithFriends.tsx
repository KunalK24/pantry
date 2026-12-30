import { isSharedRecipesResponse } from "@pantry/shared/friends";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, patchJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { useFriends } from "@/friends/useFriends";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** The switch on a recipe's page for whether friends see it. */
export default function ShareWithFriends({ recipeId, isShared, onChange, session }: { recipeId: string; isShared: boolean; onChange: (isShared: boolean) => void; session: Session }) {
  const { clearSession } = useAuth();
  const friends = useFriends(session.token).data?.friends;
  const [pending, setPending] = useState(false);

  async function change(next: boolean) {
    setPending(true);
    onChange(next);
    try {
      await patchJson("/api/friends/shared", { recipeIds: [recipeId], isShared: next }, isSharedRecipesResponse, session.token);
    } catch (caught) {
      onChange(!next);
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else Alert.alert("Sharing didn’t change", caught instanceof Error ? caught.message : "Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  const hasNoFriends = friends?.length === 0;
  const hint = hasNoFriends ? "You haven’t added any friends yet. Add one in Account."
    : isShared ? `${friends?.length === 1 ? friends[0].name : "Your friends"} can see and save this.` : "Only you can see this recipe.";
  return <View style={styles.wrap}>
    <Pressable accessibilityRole="switch" accessibilityLabel="Share with friends" accessibilityHint={hint} accessibilityState={{ checked: isShared, disabled: pending }}
      disabled={pending} onPress={() => void change(!isShared)} style={styles.row}>
      <SymbolView name={{ ios: "person.2", android: "group", web: "group" }} tintColor={colors.primary} size={18} />
      <Text style={styles.title}>Share with friends</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.track, isShared && styles.trackOn]}>
        <View style={styles.thumb} />
      </View>
    </Pressable>
    {isShared && hasNoFriends ? <Text style={styles.detail}>{hint}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: "flex-start" },
  row: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 44 },
  title: { color: colors.text, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  detail: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  // The system switch only comes in one size, which outweighs the label here.
  track: { backgroundColor: "#cfc9ba", borderRadius: 11, height: 22, justifyContent: "center", marginLeft: 2, paddingHorizontal: 2, width: 38 },
  trackOn: { alignItems: "flex-end", backgroundColor: colors.primary },
  thumb: { backgroundColor: colors.surface, borderRadius: 9, height: 18, width: 18 },
});
