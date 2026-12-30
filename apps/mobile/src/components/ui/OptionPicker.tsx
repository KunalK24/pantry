import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormInput, placeholderColor } from "@/components/ui/form";
import { ShelfButton, sheetStyles, SheetTop } from "@/components/ui/sheet";
import { colors, toneAccents, type ShelfTone } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/**
 * A field that opens a list of common choices. With `allowCustom`, the list ends with
 * "Custom…" so people can type their own value. An empty string means nothing is chosen.
 */
export default function OptionPicker({ label, title, value, onChange, options, placeholder, noneLabel, allowCustom = false, customPlaceholder, autoCapitalize = "sentences", disabled = false, maxLength = 100, tone = "pantry" }: {
  label: string;
  title: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  placeholder: string;
  /** Adds a first row that clears the value. */
  noneLabel?: string;
  allowCustom?: boolean;
  customPlaceholder?: string;
  /** How the custom text box capitalizes; units read better left as typed. */
  autoCapitalize?: "none" | "sentences" | "words";
  disabled?: boolean;
  maxLength?: number;
  /** The section the field belongs to, which colours its list. */
  tone?: ShelfTone;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const custom = value !== "" && !options.some((option) => option.toLowerCase() === value.toLowerCase());

  function show() {
    setTyping(false);
    setDraft(custom ? value : "");
    setOpen(true);
  }

  function choose(next: string) {
    onChange(next);
    setOpen(false);
  }

  function useDraft() {
    const next = draft.trim().replace(/\s+/g, " ");
    if (next) choose(next);
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || "not set"}`} accessibilityHint="Opens a list of choices"
      accessibilityState={{ disabled, expanded: open }} disabled={disabled} onPress={show} style={[styles.trigger, disabled && styles.dimmed]}>
      <Text numberOfLines={1} style={[styles.triggerText, !value && styles.placeholder]}>{value || placeholder}</Text>
      <SymbolView name={{ ios: "chevron.up.chevron.down", android: "unfold_more", web: "unfold_more" }} size={13} tintColor={colors.textMuted} weight="semibold" />
    </Pressable>
    <Modal visible={open} animationType="fade" transparent onRequestClose={() => setOpen(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.overlay, sheetStyles.backdrop]}>
        <Pressable accessibilityLabel="Close list" accessibilityRole="button" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[sheetStyles.bottomSheet, styles.sheet]}>
          <SheetTop tone={tone} title={title} trailing={<ShelfButton tone={tone} label="Close" onPress={() => setOpen(false)} />} />
          {/* keyboardShouldPersistTaps lets the first tap on Use work while the text box has focus. */}
          {typing ? <ScrollView contentContainerStyle={[styles.customEntry, { paddingBottom: insets.bottom + 16 }]} keyboardShouldPersistTaps="handled" scrollEnabled={false} style={styles.list}>
            <FormInput accessibilityLabel={`Custom ${label.toLowerCase()}`} autoCapitalize={autoCapitalize} autoCorrect={false} autoFocus maxLength={maxLength} onChangeText={setDraft}
              onSubmitEditing={useDraft} placeholder={customPlaceholder ?? `Type a ${label.toLowerCase()}`}
              returnKeyType="done" style={styles.customInput} value={draft} />
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !draft.trim() }} disabled={!draft.trim()} onPress={useDraft}
              style={[styles.useButton, !draft.trim() && styles.dimmed]}>
              <Text style={styles.useText}>Use</Text>
            </Pressable>
          </ScrollView> : <ScrollView contentContainerStyle={[styles.rows, { paddingBottom: insets.bottom + 12 }]} style={styles.list} keyboardShouldPersistTaps="handled">
            {noneLabel !== undefined ? <Row tone={tone} label={noneLabel} muted selected={value === ""} onPress={() => choose("")} /> : null}
            {custom ? <Row tone={tone} label={value} detail="Custom" selected onPress={() => setOpen(false)} /> : null}
            {options.map((option) => <Row key={option} tone={tone} label={option} selected={option.toLowerCase() === value.toLowerCase()} onPress={() => choose(option)} />)}
            {allowCustom ? <Pressable accessibilityRole="button" accessibilityLabel="Custom…" onPress={() => setTyping(true)} style={styles.row}>
              <SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} size={15} tintColor={colors.primary} />
              <Text style={styles.customText}>Custom…</Text>
            </Pressable> : null}
          </ScrollView>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}

function Row({ tone, label, detail, selected, muted = false, onPress }: { tone: ShelfTone; label: string; detail?: string; selected: boolean; muted?: boolean; onPress: () => void }) {
  const { soft, ink } = toneAccents[tone];
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.row, selected && { backgroundColor: soft, borderBottomColor: soft }, pressed && styles.rowPressed]}>
    <Text style={[styles.rowText, muted && styles.mutedText, selected && [styles.selectedText, { color: ink }]]}>{label}</Text>
    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    {selected ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} size={15} tintColor={ink} weight="bold" /> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  trigger: {
    alignItems: "center", backgroundColor: colors.field, borderColor: colors.fieldBorder, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 46, paddingHorizontal: 12,
  },
  triggerText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  placeholder: { color: placeholderColor },
  dimmed: { opacity: 0.5 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "70%" },
  list: { flexGrow: 0 },
  rows: { paddingHorizontal: 12, paddingTop: 8 },
  row: {
    alignItems: "center", borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 12, flexDirection: "row", gap: 10, minHeight: 48, paddingHorizontal: 12,
  },
  rowPressed: { opacity: 0.6 },
  rowText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  mutedText: { color: colors.textMuted },
  selectedText: { fontWeight: "700" },
  detail: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  customText: { color: colors.primary, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  customEntry: { alignItems: "center", flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 16 },
  customInput: { flex: 1 },
  useButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 23, justifyContent: "center", minHeight: 46, paddingHorizontal: 20 },
  useText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
});
