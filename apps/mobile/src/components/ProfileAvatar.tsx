import { accountInitial, accountPhotoPath, type AccountUser } from "@pantry/shared/account";
import { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { getApiBaseUrl } from "@/config";
import { colors } from "@/theme/colors";
import { serifFont } from "@/theme/typography";

/** The signed-in person's photo, or their initial without one. */
export default function ProfileAvatar({ user, token, size }: { user: AccountUser; token: string; size: number }) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const path = accountPhotoPath(user.photoVersion);
  const source = useMemo(() => path ? {
    uri: `${getApiBaseUrl()}${path}`,
    headers: { Authorization: `Bearer ${token}` },
    cache: "default" as const,
  } : null, [path, token]);
  const circle = { borderRadius: size / 2, height: size, width: size };

  if (!source || failedPath === path) {
    return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.initial, circle]}>
      <Text allowFontScaling={false} style={[styles.initialText, { fontSize: size * 0.46 }]}>{accountInitial(user)}</Text>
    </View>;
  }
  return <Image accessibilityLabel="Your profile photo" onError={() => setFailedPath(path)} source={source} style={[styles.photo, circle]} />;
}

const styles = StyleSheet.create({
  initial: { alignItems: "center", backgroundColor: colors.primary, justifyContent: "center" },
  initialText: { color: colors.onPrimary, fontFamily: serifFont, fontWeight: "700" },
  photo: { backgroundColor: colors.surfaceMuted },
});
