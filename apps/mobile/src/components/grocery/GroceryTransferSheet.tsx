import { pantryLocations, type PantryItem } from "@pantry/shared/pantry";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { styles } from "@/components/grocery/styles";
import type { GroceryTransferApi, TransferDraft } from "@/hooks/grocery/useGroceryTransfer";

const normalized = (value: string) => value.trim().toLocaleLowerCase();

/** Pantry items this purchase can be added to: the same ingredient, unit, and storage lot. */
function matchingItems(draft: TransferDraft, pantryItems: PantryItem[]) {
  return pantryItems.filter((item) => item.quantity && normalized(item.name) === normalized(draft.name) &&
    normalized(item.unit ?? "") === normalized(draft.unit) &&
    item.location === draft.location && item.expiresOn === (draft.expiresOn.trim() || null));
}

/** Review purchases before they are added to the pantry. */
export default function GroceryTransferSheet({ transfer, busy }: { transfer: GroceryTransferApi; busy: boolean }) {
  const { drafts, updateDraft } = transfer;
  return <Modal visible={transfer.isOpen} animationType="slide" presentationStyle="fullScreen"
    onRequestClose={() => { if (!busy) transfer.close(); }}>
    <SafeAreaView style={styles.modalScreen}>
      <View style={styles.modalHeader}>
        <Text style={styles.heading}>Add purchases to pantry</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={transfer.close} style={styles.textButton}>
          <Text style={styles.secondaryText}>Cancel</Text>
        </Pressable>
      </View>
      <Text style={styles.muted}>Review each amount and location. Choose a matching pantry item only when it is the same ingredient, unit, and storage lot.</Text>
      <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
        {drafts.map((draft) => <View key={draft.lineKey} style={styles.transferReviewCard}>
          <Text style={styles.itemName}>{draft.name}</Text>
          <View style={styles.row}>
            <TextInput accessibilityLabel={`${draft.name} quantity`} editable={!busy} maxLength={100}
              onChangeText={(quantity) => updateDraft(draft.lineKey, { quantity })}
              placeholder="Quantity" style={[styles.input, styles.flex]} value={draft.quantity} />
            <TextInput accessibilityLabel={`${draft.name} unit`} editable={!busy} maxLength={100}
              onChangeText={(unit) => updateDraft(draft.lineKey, { unit, action: "create", pantryItemId: null })}
              placeholder="Unit (optional)" style={[styles.input, styles.flex]} value={draft.unit} />
          </View>
          <Text style={styles.label}>Location</Text>
          <View style={styles.transferChoices}>{[null, ...pantryLocations].map((option) =>
            <Pressable key={option ?? "none"} accessibilityRole="button" accessibilityState={{ selected: draft.location === option }}
              disabled={busy} onPress={() => updateDraft(draft.lineKey, { location: option, action: "create", pantryItemId: null })}
              style={[styles.transferChoice, draft.location === option && styles.transferChoiceSelected]}>
              <Text style={styles.secondaryText}>{option ?? "Not set"}</Text>
            </Pressable>)}</View>
          <TextInput accessibilityLabel={`${draft.name} expiration date`} editable={!busy} maxLength={10}
            onChangeText={(expiresOn) => updateDraft(draft.lineKey, { expiresOn, action: "create", pantryItemId: null })}
            placeholder="Expiration YYYY-MM-DD (optional)" style={styles.input} value={draft.expiresOn} />
          <Text style={styles.label}>Add as</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: draft.action === "create" }} disabled={busy}
            onPress={() => updateDraft(draft.lineKey, { action: "create", pantryItemId: null })}
            style={[styles.transferChoice, draft.action === "create" && styles.transferChoiceSelected]}>
            <Text style={styles.secondaryText}>New pantry item</Text>
          </Pressable>
          {matchingItems(draft, transfer.pantryItems).map((item) => <Pressable key={item.id} accessibilityRole="button"
            accessibilityState={{ selected: draft.pantryItemId === item.id }} disabled={busy}
            onPress={() => updateDraft(draft.lineKey, { action: "merge", pantryItemId: item.id })}
            style={[styles.transferChoice, draft.pantryItemId === item.id && styles.transferChoiceSelected]}>
            <Text style={styles.secondaryText}>Add to {item.name} · {item.quantity ?? "?"} {item.unit ?? ""}</Text>
          </Pressable>)}
        </View>)}
      </ScrollView>
      {transfer.error ? <Text accessibilityRole="alert" style={styles.error}>{transfer.error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy || drafts.length === 0}
        onPress={() => void transfer.confirm()} style={[styles.modalAction, busy && styles.disabled]}>
        <Text style={styles.actionText}>{busy ? "Adding…" : `Confirm ${drafts.length} ${drafts.length === 1 ? "item" : "items"}`}</Text>
      </Pressable>
    </SafeAreaView>
  </Modal>;
}
