import type { AccountUser } from "@pantry/shared/account";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import ProfileAvatar from "@/components/ProfileAvatar";
import { FoodRow, Plank } from "@/components/Shelf";
import { colors } from "@/theme/colors";

const AVATAR_SIZE = 124;

/** The profile photo standing on a kitchen shelf, for the screens that change it. */
export default function ProfileShelf({ user, token, busy }: { user: AccountUser; token: string; busy: boolean }) {
  return <View style={styles.shelf}>
    <View style={styles.wall}>
      <FoodRow foods={["oil", "garlic"]} height={92} width={76} />
      <View style={styles.avatar}>
        <ProfileAvatar user={user} token={token} size={AVATAR_SIZE} />
        {busy ? <View style={styles.busy}><ActivityIndicator accessibilityLabel="Saving photo" color={colors.onPrimary} /></View> : null}
      </View>
      <FoodRow foods={["tomatoes", "basil"]} height={92} width={76} />
    </View>
    <Plank />
  </View>;
}

const styles = StyleSheet.create({
  shelf: { borderRadius: 24, overflow: "hidden" },
  wall: { alignItems: "flex-end", backgroundColor: colors.sage, flexDirection: "row", justifyContent: "center", gap: 14, paddingHorizontal: 16, paddingTop: 24 },
  avatar: { borderColor: colors.onPrimary, borderRadius: AVATAR_SIZE, borderWidth: 4, marginBottom: 14, overflow: "hidden" },
  busy: { bottom: 0, left: 0, position: "absolute", right: 0, top: 0, alignItems: "center", backgroundColor: "rgba(20, 32, 25, 0.5)", justifyContent: "center" },
});
