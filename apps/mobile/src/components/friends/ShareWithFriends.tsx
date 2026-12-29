import { isSharedRecipesResponse } from "@pantry/shared/friends";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, StyleSheet, Switch, Text, View } from "react-native";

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

  const detail = friends?.length === 0 ? "You haven’t added any friends yet. Add one in Account."
    : isShared ? `${friends?.length === 1 ? friends[0].name : "Your friends"} can see and save this.` : "Only you can see this recipe.";
  return <View style={styles.card}>
    <SymbolView name={{ ios: "person.2", android: "group", web: "group" }} tintColor={colors.accent} size={22} />
    <View style={styles.copy}>
      <Text style={styles.title}>Share with friends</Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
    <Switch accessibilityLabel="Share with friends" accessibilityHint={detail} disabled={pending} onValueChange={(next) => void change(next)} style={styles.switch}
      trackColor={{ true: colors.primary }} value={isShared} />
  </View>;
}

const styles = StyleSheet.create({
  card: { alignItems: "center", backgroundColor: "#f6e4d9", borderRadius: 20, flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  copy: { flex: 1, gap: 1 },
  title: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  detail: { color: "#4e5c52", fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  switch: { alignSelf: "center" }, // It aligns itself to the top otherwise.
});
