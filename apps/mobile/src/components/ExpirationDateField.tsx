import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { isValidPantryDate } from "@/pantry/item";
import { sansFont } from "@/theme/typography";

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

export default function ExpirationDateField({ value, onChange, disabled = false }: {
  value: string;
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
    <Pressable accessibilityRole="button" accessibilityLabel={`Expiration date: ${value ? displayDate(value) : "not set"}`}
      accessibilityState={{ expanded: open, disabled }} disabled={disabled}
      onPress={() => { if (!open) setMonth(initialMonth(value)); setOpen((current) => !current); }} style={styles.trigger}>
      <Text style={value ? styles.triggerText : styles.placeholder}>{displayDate(value)}</Text>
      <Text style={styles.chevron}>{open ? "⌃" : "⌄"}</Text>
    </Pressable>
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
  trigger: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", minHeight: 46, paddingHorizontal: 12 },
  triggerText: { color: "#1e3325", fontFamily: sansFont, fontSize: 16 },
  placeholder: { color: "#526354", fontFamily: sansFont, fontSize: 16 },
  chevron: { color: "#35644f", fontFamily: sansFont, fontSize: 22 },
  calendar: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, gap: 8, padding: 8 },
  monthHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  monthArrow: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  monthArrowText: { color: "#35644f", fontFamily: sansFont, fontSize: 30 },
  monthTitle: { color: "#244c38", fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { alignItems: "center", justifyContent: "center", width: "14.2857%" },
  weekday: { color: "#526354", fontFamily: sansFont, fontSize: 13, fontWeight: "700", paddingVertical: 8 },
  dayButton: { alignItems: "center", borderRadius: 22, justifyContent: "center", minHeight: 44, width: "100%" },
  selectedDay: { backgroundColor: "#35644f" },
  dayText: { color: "#244c38", fontFamily: sansFont, fontSize: 15 },
  selectedDayText: { color: "#ffffff", fontWeight: "700" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  action: { justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  actionText: { color: "#35644f", fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
});
