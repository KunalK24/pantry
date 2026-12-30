import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, toneAccents, type ShelfTone } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** A compact two-or-more option switch, like the iOS segmented control. With a `tone`, the choice is filled with that section's colour. */
export default function SegmentedControl<T extends string>({ options, value, onChange, tone }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; tone?: ShelfTone;
}) {
  const accent = tone && toneAccents[tone];
  return <View accessibilityRole="tablist" style={[styles.track, accent && { backgroundColor: accent.soft }]}>
    {options.map((option) => {
      const selected = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected }}
        onPress={() => { if (!selected) onChange(option.value); }} style={[styles.segment, selected && styles.selected, selected && accent && { backgroundColor: accent.fill }]}>
        <Text style={[styles.label, accent && { color: accent.ink }, selected && styles.selectedLabel, selected && accent && { color: accent.onFill }]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.surfaceMuted, borderRadius: 20, flexDirection: "row", padding: 3 },
  segment: { alignItems: "center", borderRadius: 17, flex: 1, justifyContent: "center", minHeight: 34 },
  selected: {
    backgroundColor: colors.surface, elevation: 1,
    shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2,
  },
  label: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  selectedLabel: { color: colors.text, fontWeight: "700" },
});
