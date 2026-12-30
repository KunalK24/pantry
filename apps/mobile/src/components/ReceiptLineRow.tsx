import {
  isRowUncertain, printedLineText, receiptAmountText, receiptPantryMatchText, receiptRowError, receiptRowNote, receiptText, rowLocation,
  rowPantryTarget, rowUseBy, type ReceiptRow,
} from "@pantry/shared/receipt";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import ExpirationDateField from "@/components/ExpirationDateField";
import { ChipGroup, Field, FormInput, formStyles, placeholderColor } from "@/components/ui/form";
import OptionPicker from "@/components/ui/OptionPicker";
import type { ReceiptReview } from "@/hooks/useReceiptReview";
import { commonPantryLocations, commonPantryUnits, pantryPackageUnits } from "@/pantry/item";
import { localDateKey } from "@/recipes/cooking";
import { colors, type ShelfTone } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00.000Z`));
}

function RowDetails({ row, review, tone }: { row: ReceiptRow; review: ReceiptReview; tone: ShelfTone }) {
  const busy = review.isSaving;
  const target = rowPantryTarget(row, review.matches);
  const options = review.matches?.rows.find((match) => match.id === row.id)?.pantry ?? [];
  const change = (update: Partial<ReceiptRow>) => review.change(row.id, update);
  const name = row.name || "this line";
  return <View style={styles.details}>
    <View style={formStyles.row}>
      <Field label="Quantity" style={formStyles.grow}>
        <FormInput accessibilityLabel={`${name} quantity`} editable={!busy} keyboardType="decimal-pad" maxLength={100}
          onChangeText={(quantity) => change({ quantity })} placeholder="e.g. 2" value={row.quantity} />
      </Field>
      <Field label="Unit" style={formStyles.grow}>
        <OptionPicker tone={tone} label={`${name} unit`} title="Unit" value={row.unit} options={commonPantryUnits} disabled={busy} placeholder="No unit"
          noneLabel="No unit" allowCustom autoCapitalize="none" customPlaceholder="e.g. sprigs" onChange={(unit) => change({ unit })} />
      </Field>
    </View>
    <View style={formStyles.row}>
      <Field label="Size of each" style={formStyles.grow}>
        <FormInput accessibilityLabel={`${name} size of each`} editable={!busy} keyboardType="decimal-pad" maxLength={20}
          onChangeText={(packageQuantity) => change({ packageQuantity })} placeholder="e.g. 16" value={row.packageQuantity} />
      </Field>
      <Field label="Size unit" style={formStyles.grow}>
        <OptionPicker tone={tone} label={`${name} size unit`} title="Size unit" value={row.packageUnit} options={pantryPackageUnits} disabled={busy}
          placeholder="No size" noneLabel="No size" onChange={(packageUnit) => change({ packageUnit })} />
      </Field>
    </View>
    {options.length ? <Field label="Already in your pantry">
      <ChipGroup tone={tone} options={["", ...options.map(({ id }) => id)]} value={target?.id ?? ""} disabled={busy}
        labelFor={(id) => { const match = options.find((option) => option.id === id); return match ? receiptPantryMatchText(match) : "Add as a new item"; }}
        onChange={(pantryItemId) => change({ pantryItemId })} />
    </Field> : null}
    {target ? <Text style={formStyles.hint}>The existing pantry item keeps its location and expiration date.</Text> : <>
      <Field label="Location">
        <OptionPicker tone={tone} label={`${name} location`} title="Where is it kept?" value={rowLocation(row)} options={commonPantryLocations} disabled={busy}
          placeholder="No location" noneLabel="No location" allowCustom maxLength={60} customPlaceholder="e.g. Garage shelf" onChange={(location) => change({ location })} />
      </Field>
      <Field label="Expiration date">
        <ExpirationDateField value={rowUseBy(row, localDateKey(new Date()))} isEstimate={row.expiresOn === null} disabled={busy}
          onChange={(expiresOn) => change({ expiresOn })} />
      </Field>
    </>}
  </View>;
}

/** One line of a receipt: what Pantry thinks it is, what the receipt says, and where it will go. */
export default function ReceiptLineRow({ row, review, tone, isFirst }: { row: ReceiptRow; review: ReceiptReview; tone: ShelfTone; isFirst: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const busy = review.isSaving;
  const isUncertain = isRowUncertain(row);
  const note = receiptRowNote(row);
  const target = rowPantryTarget(row, review.matches);
  const useBy = rowUseBy(row, localDateKey(new Date()));
  const printed = printedLineText(row.line) || "a line with no wording";
  const problem = review.showErrors && row.selected ? receiptRowError(row) : null;
  const summary = [
    receiptAmountText(row),
    ...(target ? [receiptPantryMatchText(target)] : [rowLocation(row) || "No location", useBy ? `Use by ${formatDate(useBy)}` : null]),
  ].filter(Boolean).join(" · ");
  return <View style={[styles.row, !isFirst && styles.divider, isUncertain && styles.uncertain]}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={`Add ${row.name || printed}`} accessibilityState={{ checked: row.selected, disabled: busy }}
      disabled={busy} hitSlop={12} onPress={() => review.change(row.id, { selected: !row.selected })} style={[styles.check, row.selected && styles.checkOn]}>
      {row.selected ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} size={12} tintColor={colors.onPrimary} weight="bold" /> : null}
    </Pressable>
    <View style={styles.body}>
      <TextInput accessibilityLabel={`Name for ${printed}`} editable={!busy} maxLength={200} onChangeText={(name) => review.change(row.id, { name })}
        placeholder="What is this?" placeholderTextColor={placeholderColor} style={[styles.name, !row.selected && styles.dimmed]} value={row.name} />
      <Text style={styles.printed}>Receipt: <Text style={styles.printedText}>{printed}</Text></Text>
      {note ? <View style={styles.noteRow}>
        <Text style={[styles.note, isUncertain && styles.noteUncertain]}>{note}</Text>
        {isUncertain && row.line.kind === "food" ? <Pressable accessibilityRole="button" accessibilityLabel={`${receiptText.looksRight}: ${row.name}`} disabled={busy} hitSlop={8}
          onPress={() => review.change(row.id, { isConfirmed: true })} style={({ pressed }) => [styles.confirm, pressed && styles.dimmed]}>
          <Text style={styles.linkText}>{receiptText.looksRight}</Text>
        </Pressable> : null}
      </View> : null}
      {row.selected ? <Pressable accessibilityRole="button" accessibilityLabel={`${summary}. ${isOpen ? "Hide" : "Edit"} details for ${row.name || printed}`}
        accessibilityState={{ expanded: isOpen, disabled: busy }} disabled={busy} onPress={() => setIsOpen((open) => !open)} style={({ pressed }) => [styles.summary, pressed && styles.dimmed]}>
        <Text style={styles.summaryText}>{summary}</Text>
        <Text style={styles.linkText}>{isOpen ? "Hide" : "Edit"}</Text>
      </Pressable> : null}
      {problem ? <Text accessibilityRole="alert" style={styles.problem}>{problem}</Text> : null}
      {isOpen && row.selected ? <RowDetails review={review} row={row} tone={tone} /> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "flex-start", flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  uncertain: { backgroundColor: "#fff7e9" },
  check: { alignItems: "center", borderColor: "#b9c7b6", borderRadius: 7, borderWidth: 1.5, height: 24, justifyContent: "center", marginTop: 6, width: 24 },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  body: { flex: 1, gap: 2 },
  name: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "600", minHeight: 36, paddingVertical: 4 },
  printed: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  printedText: { fontFamily: "Menlo", fontSize: 12 },
  noteRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 2 },
  note: { color: colors.textMuted, flexShrink: 1, fontFamily: sansFont, fontSize: 14, fontWeight: "600", lineHeight: 19 },
  noteUncertain: { color: colors.warning },
  confirm: { backgroundColor: colors.surface, borderColor: "#cfc9ba", borderRadius: 17, borderWidth: 1, justifyContent: "center", minHeight: 34, paddingHorizontal: 14 },
  summary: { alignItems: "center", flexDirection: "row", gap: 10, minHeight: 40 },
  summaryText: { color: colors.textMuted, flex: 1, fontFamily: sansFont, fontSize: 14, lineHeight: 19 },
  linkText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  problem: { color: colors.danger, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
  details: { gap: 12, paddingBottom: 6, paddingTop: 6 },
  dimmed: { opacity: 0.55 },
});
