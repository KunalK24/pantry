import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { formatDayLabel, shiftCalendarDate } from "@/meal-planner/plan";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

const letters = ["M", "T", "W", "T", "F", "S", "S"];

function monthDay(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** "Dec 14 – 20", or "Dec 28 – Jan 3" across months. */
export function weekRange(weekStart: string) {
  const end = shiftCalendarDate(weekStart, 6);
  return `${monthDay(weekStart)} – ${end.slice(5, 7) === weekStart.slice(5, 7) ? Number(end.slice(8)) : monthDay(end)}`;
}

/** Week arrows, then the seven days, with a dot under any day that has a meal planned. */
export default function PlannerWeekBar({ weekStart, isThisWeek, todayOffset, selectedDay, counts, disabled, onSelectDay, onChangeWeek, onThisWeek }: {
  weekStart: string;
  isThisWeek: boolean;
  todayOffset: number;
  selectedDay: number;
  counts: number[];
  disabled: boolean;
  onSelectDay: (day: number) => void;
  onChangeWeek: (amount: number) => void;
  onThisWeek: () => void;
}) {
  return <View style={styles.wrap}>
    <View style={styles.weekRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous week" disabled={disabled} hitSlop={6}
        onPress={() => onChangeWeek(-1)} style={styles.arrow}>
        <SymbolView name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }} tintColor={colors.primary} size={15} weight="semibold" />
      </Pressable>
      <View style={styles.weekCopy}>
        <Text style={styles.weekLabel}>{weekRange(weekStart)}</Text>
        {isThisWeek ? <Text style={styles.thisWeek}>This week</Text> : <Pressable accessibilityRole="button" disabled={disabled} hitSlop={8} onPress={onThisWeek}>
          <Text style={styles.jump}>Back to this week</Text>
        </Pressable>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Next week" disabled={disabled} hitSlop={6}
        onPress={() => onChangeWeek(1)} style={styles.arrow}>
        <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={colors.primary} size={15} weight="semibold" />
      </Pressable>
    </View>
    <View accessibilityRole="tablist" style={styles.days}>
      {letters.map((letter, day) => {
        const selected = day === selectedDay;
        const today = isThisWeek && day === todayOffset;
        const count = counts[day] ?? 0;
        return <Pressable key={day} accessibilityRole="tab" accessibilityState={{ selected }}
          accessibilityLabel={`${today ? "Today, " : ""}${formatDayLabel(weekStart, day)}, ${count} ${count === 1 ? "meal" : "meals"}`}
          onPress={() => onSelectDay(day)} style={styles.day}>
          <Text style={[styles.letter, today && styles.todayText]}>{letter}</Text>
          <View style={[styles.number, today && !selected && styles.todayRing, selected && styles.selected]}>
            <Text style={[styles.numberText, today && styles.todayText, selected && styles.selectedText]}>
              {Number(shiftCalendarDate(weekStart, day).slice(8))}
            </Text>
          </View>
          <View style={styles.dots}>
            {count > 0 ? <View style={styles.dot} /> : null}
          </View>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface, borderRadius: 16, paddingBottom: 8, paddingHorizontal: 6, paddingTop: 4,
    shadowColor: "#1b2b20", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1,
  },
  weekRow: { alignItems: "center", flexDirection: "row" },
  arrow: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  weekCopy: { alignItems: "center", flex: 1 },
  weekLabel: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  thisWeek: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, fontWeight: "600" },
  jump: { color: colors.primary, fontFamily: sansFont, fontSize: 12, fontWeight: "700" },
  days: { flexDirection: "row" },
  day: { alignItems: "center", flex: 1, gap: 4, paddingVertical: 2 },
  letter: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, fontWeight: "600" },
  number: { alignItems: "center", borderRadius: 17, height: 34, justifyContent: "center", width: 34 },
  numberText: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  todayRing: { borderColor: colors.primary, borderWidth: 1.5 },
  todayText: { color: colors.primary, fontWeight: "700" },
  selected: { backgroundColor: colors.primary },
  selectedText: { color: colors.onPrimary, fontWeight: "700" },
  dots: { alignItems: "center", height: 5, justifyContent: "center" },
  dot: { backgroundColor: colors.accent, borderRadius: 2.5, height: 5, width: 5 },
});
