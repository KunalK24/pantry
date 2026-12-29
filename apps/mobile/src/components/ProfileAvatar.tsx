import { accountInitial, accountPhotoPath, type AccountUser } from "@pantry/shared/account";
import { friendPhotoPath, type Friend } from "@pantry/shared/friends";
import { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { getApiBaseUrl } from "@/config";
import { colors } from "@/theme/colors";
import { serifFont } from "@/theme/typography";

type AvatarProps = { path: string | null; initial: string; label?: string; token: string; size: number };

/** A person's photo, or their initial without one. Without a label, screen readers skip it. */
function Avatar({ path, initial, label, token, size }: AvatarProps) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const source = useMemo(() => path ? {
    uri: `${getApiBaseUrl()}${path}`,
    headers: { Authorization: `Bearer ${token}` },
    cache: "default" as const,
  } : null, [path, token]);
  const circle = { borderRadius: size / 2, height: size, width: size };

  if (!source || failedPath === path) {
    return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.initial, circle]}>
      <Text allowFontScaling={false} style={[styles.initialText, { fontSize: size * 0.46 }]}>{initial}</Text>
    </View>;
  }
  return <Image accessible={label !== undefined} accessibilityLabel={label} onError={() => setFailedPath(path)} source={source} style={[styles.photo, circle]} />;
}

/** The signed-in person. */
export default function ProfileAvatar({ user, token, size }: { user: AccountUser; token: string; size: number }) {
  return <Avatar path={accountPhotoPath(user.photoVersion)} initial={accountInitial(user)} label="Your profile photo" token={token} size={size} />;
}

/** A friend. Their name is always shown beside it. */
export function FriendAvatar({ friend, token, size }: { friend: Friend; token: string; size: number }) {
  return <Avatar path={friendPhotoPath(friend)} initial={accountInitial({ name: friend.name, email: "" })} token={token} size={size} />;
}

const styles = StyleSheet.create({
  initial: { alignItems: "center", backgroundColor: colors.primary, justifyContent: "center" },
  initialText: { color: colors.onPrimary, fontFamily: serifFont, fontWeight: "700" },
  photo: { backgroundColor: colors.surfaceMuted },
});
