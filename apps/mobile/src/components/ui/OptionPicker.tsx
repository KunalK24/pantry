import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { placeholderColor } from "@/components/ui/form";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/**
 * A field that opens a list of common choices. With `allowCustom`, the list ends with
 * "Custom…" so people can type their own value. An empty string means nothing is chosen.
 */
export default function OptionPicker({ label, title, value, onChange, options, placeholder, noneLabel, allowCustom = false, customPlaceholder, autoCapitalize = "sentences", disabled = false, maxLength = 100 }: {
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
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <Pressable accessibilityLabel="Close list" accessibilityRole="button" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(false)}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          {/* keyboardShouldPersistTaps lets the first tap on Use work while the text box has focus. */}
          {typing ? <ScrollView contentContainerStyle={styles.customEntry} keyboardShouldPersistTaps="handled" scrollEnabled={false} style={styles.list}>
            <TextInput accessibilityLabel={`Custom ${label.toLowerCase()}`} autoCapitalize={autoCapitalize} autoCorrect={false} autoFocus maxLength={maxLength} onChangeText={setDraft}
              onSubmitEditing={useDraft} placeholder={customPlaceholder ?? `Type a ${label.toLowerCase()}`} placeholderTextColor={placeholderColor}
              returnKeyType="done" style={styles.customInput} value={draft} />
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !draft.trim() }} disabled={!draft.trim()} onPress={useDraft}
              style={[styles.useButton, !draft.trim() && styles.dimmed]}>
              <Text style={styles.useText}>Use</Text>
            </Pressable>
          </ScrollView> : <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {noneLabel !== undefined ? <Row label={noneLabel} muted selected={value === ""} onPress={() => choose("")} /> : null}
            {custom ? <Row label={value} detail="Custom" selected onPress={() => setOpen(false)} /> : null}
            {options.map((option) => <Row key={option} label={option} selected={option.toLowerCase() === value.toLowerCase()} onPress={() => choose(option)} />)}
            {allowCustom ? <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.row}>
              <SymbolView name={{ ios: "pencil", android: "edit", web: "edit" }} size={15} tintColor={colors.primary} />
              <Text style={styles.customText}>Custom…</Text>
            </Pressable> : null}
          </ScrollView>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}

function Row({ label, detail, selected, muted = false, onPress }: { label: string; detail?: string; selected: boolean; muted?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
    style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
    <Text style={[styles.rowText, muted && styles.mutedText]}>{label}</Text>
    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    {selected ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} size={15} tintColor={colors.primary} weight="semibold" /> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  trigger: {
    alignItems: "center", backgroundColor: colors.surfaceMuted, borderRadius: 10, flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 12,
  },
  triggerText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  placeholder: { color: placeholderColor },
  dimmed: { opacity: 0.5 },
  overlay: { backgroundColor: "rgba(25, 39, 30, 0.4)", flex: 1, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: "70%", paddingHorizontal: 16, paddingTop: 14 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingBottom: 6 },
  title: { color: colors.text, fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
  close: { color: colors.primary, fontFamily: sansFont, fontSize: 16 },
  list: { flexGrow: 0 },
  row: {
    alignItems: "center", borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: 10, minHeight: 48,
  },
  rowPressed: { opacity: 0.6 },
  rowText: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16 },
  mutedText: { color: colors.textMuted },
  detail: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
  customText: { color: colors.primary, flex: 1, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  customEntry: { alignItems: "center", flexDirection: "row", gap: 8, paddingVertical: 10 },
  customInput: {
    backgroundColor: colors.surfaceMuted, borderRadius: 10, color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, minHeight: 44, paddingHorizontal: 12,
  },
  useButton: { alignItems: "center", backgroundColor: colors.primary, borderRadius: 10, justifyContent: "center", minHeight: 44, paddingHorizontal: 16 },
  useText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
});
