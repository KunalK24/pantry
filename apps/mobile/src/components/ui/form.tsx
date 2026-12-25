import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from "react-native";

import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

type HeaderAction = { label: string; onPress: () => void; accessibilityLabel?: string; disabled?: boolean; busy?: boolean };

/** Top bar for full-screen forms and sheets: a text action, a centred title, and a primary action. */
export function SheetHeader({ title, left, right }: { title: string; left?: HeaderAction; right?: HeaderAction }) {
  return <View style={styles.header}>
    <View style={styles.headerSide}>
      {left ? <Pressable accessibilityRole="button" accessibilityLabel={left.accessibilityLabel} disabled={left.disabled} hitSlop={8}
        onPress={left.onPress} style={styles.headerTextButton}>
        <Text style={[styles.headerText, left.disabled && styles.dimmed]}>{left.label}</Text>
      </Pressable> : null}
    </View>
    <Text accessibilityRole="header" adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} style={styles.headerTitle}>{title}</Text>
    <View style={[styles.headerSide, styles.headerRight]}>
      {right ? <Pressable accessibilityRole="button" accessibilityLabel={right.accessibilityLabel}
        accessibilityState={{ disabled: right.disabled || right.busy, busy: right.busy }} disabled={right.disabled || right.busy}
        hitSlop={6} onPress={right.onPress} style={[styles.headerPrimary, right.disabled && styles.dimmed]}>
        {right.busy ? <ActivityIndicator color={colors.onPrimary} size="small" /> : <Text style={styles.headerPrimaryText}>{right.label}</Text>}
      </Pressable> : null}
    </View>
  </View>;
}

/** A titled white card that groups related fields. */
export function FormSection({ title, hint, children, style }: { title?: string; hint?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={styles.section}>
    {title ? <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text> : null}
    <View style={[styles.card, style]}>{children}</View>
    {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
  </View>;
}

/** A small label above a control. */
export function Field({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.field, style]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    {children}
  </View>;
}

/** Single-choice chips that wrap onto new lines. */
export function ChipGroup<T extends string | null>({ options, value, onChange, labelFor, disabled = false, isSelected }: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  labelFor: (value: T) => string;
  disabled?: boolean;
  isSelected?: (option: T) => boolean;
}) {
  return <View style={styles.chips}>
    {options.map((option) => {
      const selected = isSelected ? isSelected(option) : option === value;
      return <Pressable key={option ?? "none"} accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
        onPress={() => onChange(option)} style={[styles.chip, selected && styles.chipSelected]}>
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{labelFor(option)}</Text>
      </Pressable>;
    })}
  </View>;
}

/** A number field with − and + buttons either side. */
export function Stepper({ value, onChange, onStep, disabled = false, label }: {
  value: string;
  onChange: (value: string) => void;
  onStep: (change: number) => void;
  disabled?: boolean;
  label: string;
}) {
  const stepDisabled = disabled || (Boolean(value.trim()) && !Number.isFinite(Number(value)));
  return <View style={styles.stepper}>
    <Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity by one" disabled={stepDisabled}
      onPress={() => onStep(-1)} style={[styles.stepButton, stepDisabled && styles.dimmed]}>
      <SymbolView name={{ ios: "minus", android: "remove", web: "remove" }} size={16} tintColor={colors.primary} weight="semibold" />
    </Pressable>
    <TextInput accessibilityLabel={label} editable={!disabled} maxLength={100} onChangeText={onChange} placeholder="0"
      placeholderTextColor={placeholderColor} style={styles.stepInput} value={value} />
    <Pressable accessibilityRole="button" accessibilityLabel="Increase quantity by one" disabled={stepDisabled}
      onPress={() => onStep(1)} style={[styles.stepButton, stepDisabled && styles.dimmed]}>
      <SymbolView name={{ ios: "plus", android: "add", web: "add" }} size={16} tintColor={colors.primary} weight="semibold" />
    </Pressable>
  </View>;
}

/** A compact round icon button for row actions such as remove or reorder. */
export function IconButton({ icon, label, onPress, disabled = false, tone = "muted" }: {
  icon: SymbolViewProps["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "muted" | "danger" | "primary";
}) {
  const tint = tone === "danger" ? colors.danger : tone === "primary" ? colors.primary : colors.textMuted;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={4}
    onPress={onPress} style={[styles.iconButton, disabled && styles.faded]}>
    <SymbolView name={icon} size={18} tintColor={tint} weight="medium" />
  </Pressable>;
}

/** A full-width row inside a card, used for "Add ingredient" style actions. */
export function AddRowButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.addRow, disabled && styles.faded]}>
    <SymbolView name={{ ios: "plus.circle.fill", android: "add_circle", web: "add_circle" }} size={20} tintColor={colors.primary} />
    <Text style={styles.addRowText}>{label}</Text>
  </Pressable>;
}

/** Wide primary and secondary buttons for the end of a form. */
export function FormButton({ label, onPress, disabled = false, busy = false, variant = "primary" }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; variant?: "primary" | "secondary";
}) {
  const primary = variant === "primary";
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy}
    onPress={onPress} style={[primary ? styles.primaryButton : styles.secondaryButton, (disabled || busy) && styles.dimmed]}>
    {busy ? <ActivityIndicator color={primary ? colors.onPrimary : colors.primary} /> :
      <Text style={primary ? styles.primaryButtonText : styles.secondaryButtonText}>{label}</Text>}
  </Pressable>;
}

/** A coloured message strip for errors and notes. */
export function Banner({ tone = "error", children }: { tone?: "error" | "info"; children: ReactNode }) {
  return <View style={[styles.banner, tone === "error" ? styles.bannerError : styles.bannerInfo]}>
    <Text accessibilityRole={tone === "error" ? "alert" : undefined} style={[styles.bannerText, tone === "error" && styles.bannerErrorText]}>{children}</Text>
  </View>;
}

export const placeholderColor = "#8b968d";

export const formStyles = StyleSheet.create({
  input: {
    backgroundColor: colors.surfaceMuted, borderRadius: 10, color: colors.text, fontFamily: sansFont, fontSize: 16,
    minHeight: 44, paddingHorizontal: 12, paddingVertical: 10,
  },
  multiline: { minHeight: 84, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: 10 },
  grow: { flex: 1 },
  divider: { backgroundColor: colors.border, height: StyleSheet.hairlineWidth },
  hint: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18 },
});

const styles = StyleSheet.create({
  header: { alignItems: "center", flexDirection: "row", minHeight: 52, paddingHorizontal: 16 },
  headerSide: { flex: 1, flexDirection: "row" },
  headerRight: { justifyContent: "flex-end" },
  headerTextButton: { justifyContent: "center", minHeight: 44 },
  headerText: { color: colors.primary, fontFamily: sansFont, fontSize: 17 },
  headerTitle: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", maxWidth: "60%", textAlign: "center" },
  headerPrimary: {
    alignItems: "center", backgroundColor: colors.primary, borderRadius: 18, justifyContent: "center", minHeight: 36, minWidth: 64, paddingHorizontal: 16,
  },
  headerPrimaryText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  section: { gap: 8 },
  sectionTitle: { color: colors.text, fontFamily: serifFont, fontSize: 19, fontWeight: "700", letterSpacing: -0.3, paddingHorizontal: 4 },
  sectionHint: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 20, gap: 14, padding: 14 },
  field: { gap: 6 },
  fieldLabel: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 17, borderWidth: 1, justifyContent: "center", minHeight: 34, paddingHorizontal: 12,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "600" },
  chipTextSelected: { color: colors.onPrimary },
  stepper: { alignItems: "center", backgroundColor: colors.surfaceMuted, borderRadius: 10, flexDirection: "row", minHeight: 44 },
  stepButton: { alignItems: "center", height: 44, justifyContent: "center", width: 40 },
  stepInput: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600", minHeight: 44, textAlign: "center" },
  iconButton: { alignItems: "center", height: 32, justifyContent: "center", width: 32 },
  addRow: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 40 },
  addRowText: { color: colors.primary, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  primaryButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 26, justifyContent: "center", minHeight: 50, paddingHorizontal: 16 },
  primaryButtonText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  secondaryButton: { alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 26, justifyContent: "center", minHeight: 50, paddingHorizontal: 16 },
  secondaryButtonText: { color: colors.primary, fontFamily: sansFont, fontSize: 16, fontWeight: "700" },
  banner: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  bannerError: { backgroundColor: colors.dangerSoft },
  bannerInfo: { backgroundColor: colors.primarySoft },
  bannerText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, lineHeight: 20 },
  bannerErrorText: { color: colors.danger },
  dimmed: { opacity: 0.5 },
  faded: { opacity: 0.3 },
});
