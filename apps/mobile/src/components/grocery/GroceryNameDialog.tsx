import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";

import { styles } from "@/components/grocery/styles";

type NameFormProps = {
  /** The current name when renaming. */
  currentName?: string;
  busy: boolean;
  /** Resolves to whether the dialog can close. */
  onSubmit: (name: string, showError: (message: string) => void) => Promise<boolean>;
  onClose: () => void;
};

function NameForm({ currentName, busy, onSubmit, onClose }: NameFormProps) {
  const isRenaming = currentName !== undefined;
  const [value, setValue] = useState(currentName ?? "");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const name = value.trim();
    if (!name || name.length > 100) { setError("Enter a list name up to 100 characters."); return; }
    setError(null);
    if (name === currentName || await onSubmit(name, setError)) onClose();
  }

  return <View accessibilityViewIsModal style={styles.nameDialog}>
    <Text style={styles.nameDialogTitle}>{isRenaming ? "Rename list" : "Create a list"}</Text>
    <Text style={styles.muted}>{isRenaming ? "Give this grocery list a new name." : "Name this list for a trip, meal plan, or the week ahead."}</Text>
    <TextInput accessibilityLabel="Grocery list name" autoFocus editable={!busy} maxLength={100}
      onChangeText={(next) => { setValue(next); setError(null); }} placeholder="List name" style={styles.input} value={value} />
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <View style={styles.nameDialogActions}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={styles.textButton}>
        <Text style={styles.secondaryText}>Cancel</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={styles.modalAction}>
        <Text style={styles.actionText}>{busy ? "Saving…" : isRenaming ? "Save name" : "Create list"}</Text>
      </Pressable>
    </View>
  </View>;
}

export default function GroceryNameDialog({ visible, ...form }: NameFormProps & { visible: boolean }) {
  return <Modal visible={visible} animationType="fade" transparent onRequestClose={() => { if (!form.busy) form.onClose(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <View style={styles.nameModalBackdrop}>
        {visible ? <NameForm {...form} /> : null}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
