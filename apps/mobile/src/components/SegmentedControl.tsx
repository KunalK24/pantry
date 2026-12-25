import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** A compact two-or-more option switch, like the iOS segmented control. */
export default function SegmentedControl<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void;
}) {
  return <View accessibilityRole="tablist" style={styles.track}>
    {options.map((option) => {
      const selected = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected }}
        onPress={() => { if (!selected) onChange(option.value); }} style={[styles.segment, selected && styles.selected]}>
        <Text style={[styles.label, selected && styles.selectedLabel]}>{option.label}</Text>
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
