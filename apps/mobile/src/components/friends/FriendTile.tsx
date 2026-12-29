import type { Friend } from "@pantry/shared/friends";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FriendAvatar } from "@/components/ProfileAvatar";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const SIZE = 60;

function Tile({ name, label, isSelected, onPress, children }: { name: string; label: string; isSelected?: boolean; onPress: () => void; children: ReactNode }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={isSelected === undefined ? undefined : { selected: isSelected }} onPress={onPress}
    style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
    <View style={[styles.ring, isSelected && styles.ringSelected]}>{children}</View>
    <Text numberOfLines={2} style={styles.name}>{name}</Text>
  </Pressable>;
}

/** Shows only this friend's recipes. */
export default function FriendTile({ friend, token, isSelected, onPress }: { friend: Friend; token: string; isSelected: boolean; onPress: () => void }) {
  return <Tile name={friend.name} label={`${friend.name}’s recipes`} isSelected={isSelected} onPress={onPress}><FriendAvatar friend={friend} token={token} size={SIZE} /></Tile>;
}

export function EveryoneTile({ isSelected, onPress }: { isSelected: boolean; onPress: () => void }) {
  return <Tile name="Everyone" label="Everyone’s recipes" isSelected={isSelected} onPress={onPress}>
    <View style={[styles.circle, styles.everyone]}><Text allowFontScaling={false} style={styles.all}>All</Text></View>
  </Tile>;
}

export function AddFriendTile({ onPress }: { onPress: () => void }) {
  return <Tile name="Add" label="Add a friend" onPress={onPress}>
    <View style={[styles.circle, styles.add]}><SymbolView name={{ ios: "plus", android: "add", web: "add" }} size={24} tintColor={colors.text} weight="semibold" /></View>
  </Tile>;
}

const styles = StyleSheet.create({
  tile: { alignItems: "center", gap: 4, width: 82 },
  pressed: { opacity: 0.7 },
  ring: { borderColor: "transparent", borderRadius: SIZE, borderWidth: 3, padding: 3 },
  ringSelected: { borderColor: colors.primary },
  name: { color: colors.text, fontFamily: sansFont, fontSize: 13, fontWeight: "700", textAlign: "center" },
  circle: { alignItems: "center", borderRadius: SIZE / 2, height: SIZE, justifyContent: "center", width: SIZE },
  everyone: { backgroundColor: colors.sage },
  all: { color: colors.text, fontFamily: serifFont, fontSize: 20, fontWeight: "700" },
  add: { backgroundColor: colors.mustard },
});
