import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, View } from "react-native";

import { styles } from "@/components/grocery/styles";
import { Banner, FormButton, FormInput, formStyles } from "@/components/ui/form";
import { sheetStyles, SheetTop } from "@/components/ui/sheet";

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
    <SheetTop tone="groceries" title={isRenaming ? "Rename list" : "Create a list"}
      subtitle={isRenaming ? undefined : "Name it for a trip, a meal plan or the week ahead."} />
    <View style={styles.nameDialogBody}>
      <FormInput accessibilityLabel="Grocery list name" autoFocus editable={!busy} maxLength={100}
        onChangeText={(next) => { setValue(next); setError(null); }} onSubmitEditing={() => void submit()} placeholder="List name" returnKeyType="done" value={value} />
      {error ? <Banner>{error}</Banner> : null}
      <View style={formStyles.row}>
        <View style={formStyles.grow}><FormButton label="Cancel" variant="secondary" disabled={busy} onPress={onClose} /></View>
        <View style={formStyles.grow}><FormButton label={isRenaming ? "Save name" : "Create list"} busy={busy} onPress={() => void submit()} /></View>
      </View>
    </View>
  </View>;
}

export default function GroceryNameDialog({ visible, ...form }: NameFormProps & { visible: boolean }) {
  return <Modal visible={visible} animationType="fade" transparent onRequestClose={() => { if (!form.busy) form.onClose(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <View style={[styles.nameModalBackdrop, sheetStyles.backdrop]}>
        {visible ? <NameForm {...form} /> : null}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
