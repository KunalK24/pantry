import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { isValidPantryDate } from "@/pantry/item";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const weekdays = ["S", "M", "T", "W", "T", "F", "S"];

function dateParts(value: string) {
  if (!isValidPantryDate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return { year, month, day };
}

function dateKey(year: number, month: number, day: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function utcDate(year: number, monthIndex: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, day);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function displayDate(value: string) {
  const parts = dateParts(value);
  if (!parts) return "Choose a date";
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
    .format(utcDate(parts.year, parts.month - 1, parts.day));
}

function initialMonth(value: string) {
  const parts = dateParts(value);
  const today = new Date();
  return utcDate(parts?.year ?? today.getFullYear(), (parts?.month ?? today.getMonth() + 1) - 1, 1);
}

export default function ExpirationDateField({ value, onChange, disabled = false, isEstimate = false }: {
  value: string;
  /** The date is Pantry's guess, so say so until it is changed. */
  isEstimate?: boolean;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => initialMonth(value));
  const year = month.getUTCFullYear();
  const monthNumber = month.getUTCMonth();
  const firstWeekday = utcDate(year, monthNumber, 1).getUTCDay();
  const daysInMonth = utcDate(year, monthNumber + 1, 0).getUTCDate();
  const monthLabel = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", timeZone: "UTC" }).format(month);

  function selectToday() {
    const today = new Date();
    onChange(dateKey(today.getFullYear(), today.getMonth() + 1, today.getDate()));
    setOpen(false);
  }

  return <View style={styles.field}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Expiration date: ${value ? displayDate(value) : "not set"}${value && isEstimate ? ", estimated" : ""}`}
      accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      onPress={() => { if (!open) setMonth(initialMonth(value)); setOpen((current) => !current); }} style={styles.trigger}>
      <Text style={value ? styles.triggerText : styles.placeholder}>{displayDate(value)}</Text>
      <SymbolView name={open ? { ios: "chevron.up", android: "expand_less", web: "expand_less" } : { ios: "chevron.down", android: "expand_more", web: "expand_more" }}
        size={13} tintColor={colors.textMuted} weight="semibold" />
    </Pressable>
    {value && isEstimate && !open ? <Text style={styles.estimate}>Estimated. Use the date on the label if there is one.</Text> : null}
    {open ? <View style={styles.calendar}>
      <View style={styles.monthHeading}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMonth(utcDate(year, monthNumber - 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>‹</Text></Pressable>
        <Text style={styles.monthTitle}>{monthLabel}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth(utcDate(year, monthNumber + 1, 1))} style={styles.monthArrow}><Text style={styles.monthArrowText}>›</Text></Pressable>
      </View>
      <View style={styles.grid}>
        {weekdays.map((day, index) => <View key={`weekday-${index}`} style={styles.dayCell}><Text style={styles.weekday}>{day}</Text></View>)}
        {Array.from({ length: firstWeekday }, (_, index) => <View key={`blank-${index}`} style={styles.dayCell} />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1;
          const key = dateKey(year, monthNumber + 1, day);
          const selected = key === value;
          return <View key={key} style={styles.dayCell}>
            <Pressable accessibilityRole="button" accessibilityLabel={displayDate(key)} accessibilityState={{ selected }}
              onPress={() => { onChange(key); setOpen(false); }} style={[styles.dayButton, selected && styles.selectedDay]}>
              <Text style={[styles.dayText, selected && styles.selectedDayText]}>{day}</Text>
            </Pressable>
          </View>;
        })}
      </View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={selectToday} style={styles.action}><Text style={styles.actionText}>Today</Text></Pressable>
        {value ? <Pressable accessibilityRole="button" accessibilityLabel="Clear expiration date" onPress={() => { onChange(""); setOpen(false); }} style={styles.action}><Text style={styles.actionText}>Clear date</Text></Pressable> : null}
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.action}><Text style={styles.actionText}>Close</Text></Pressable>
      </View>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  trigger: { alignItems: "center", backgroundColor: colors.field, borderColor: colors.fieldBorder, borderRadius: 14, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", minHeight: 46, paddingHorizontal: 12 },
  triggerText: { color: colors.text, fontFamily: sansFont, fontSize: 16 },
  placeholder: { color: "#8b8d7c", fontFamily: sansFont, fontSize: 16 },
  estimate: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  calendar: { backgroundColor: colors.field, borderColor: colors.fieldBorder, borderRadius: 18, borderWidth: 1, gap: 4, padding: 8 },
  monthHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  monthArrow: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  monthArrowText: { color: colors.primary, fontFamily: sansFont, fontSize: 28 },
  monthTitle: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { alignItems: "center", justifyContent: "center", width: "14.2857%" },
  weekday: { color: colors.textMuted, fontFamily: sansFont, fontSize: 12, fontWeight: "700", paddingVertical: 6 },
  dayButton: { alignItems: "center", borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  selectedDay: { backgroundColor: colors.primary },
  dayText: { color: colors.text, fontFamily: sansFont, fontSize: 15 },
  selectedDayText: { color: colors.onPrimary, fontWeight: "700" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  action: { justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  actionText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
});
