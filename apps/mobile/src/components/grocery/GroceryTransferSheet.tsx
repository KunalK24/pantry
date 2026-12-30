import type { PantryItem } from "@pantry/shared/pantry";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AiConsentSheet from "@/components/AiConsentSheet";
import ExpirationDateField from "@/components/ExpirationDateField";
import { Banner, Field, formStyles, FoodTile, FormInput } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import OptionPicker from "@/components/ui/OptionPicker";
import { transferUseBy, type GroceryTransferApi, type TransferDraft } from "@/hooks/grocery/useGroceryTransfer";
import { commonPantryLocations, commonPantryUnits } from "@/pantry/item";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const normalized = (value: string) => value.trim().toLocaleLowerCase();

/** Pantry items this purchase can be added to: the same ingredient, unit, and storage lot. An estimated date rules none out. */
function matchingItems(draft: TransferDraft, pantryItems: PantryItem[]) {
  return pantryItems.filter((item) => item.quantity && normalized(item.name) === normalized(draft.name) &&
    normalized(item.unit ?? "") === normalized(draft.unit) &&
    item.location === draft.location && (draft.expiresOn === null || item.expiresOn === (draft.expiresOn || null)));
}

function amount(item: PantryItem) {
  return [item.quantity, item.unit].filter(Boolean).join(" ");
}

/** One way to add a purchase, shown as a radio row. */
function Choice({ label, detail, selected, disabled, onPress }: {
  label: string; detail?: string; selected: boolean; disabled: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
    <View style={[styles.radio, selected && styles.radioSelected]}>
      {selected ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} tintColor={colors.onPrimary} size={10} weight="bold" /> : null}
    </View>
    <View style={styles.grow}>
      <Text style={styles.choiceLabel}>{label}</Text>
      {detail ? <Text style={styles.choiceDetail}>{detail}</Text> : null}
    </View>
  </Pressable>;
}

/** An optional extra, closed until asked for, since each photo read costs an AI request. */
function PhotoFill({ busy, working, onPick }: { busy: boolean; working: boolean; onPick: (source: "camera" | "library") => void }) {
  const choices = [
    { source: "camera" as const, label: "Take photo", icon: { ios: "camera", android: "photo_camera", web: "photo_camera" } as const },
    { source: "library" as const, label: "Choose photo", icon: { ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" } as const },
  ];
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen) {
    return <Pressable accessibilityRole="button" disabled={busy} onPress={() => setIsOpen(true)}
      style={({ pressed }) => [styles.photoOpen, (pressed || busy) && styles.pressed]}>
      <SymbolView name={{ ios: "camera", android: "photo_camera", web: "photo_camera" }} tintColor={colors.primary} size={16} weight="semibold" />
      <Text style={styles.photoButtonText}>Use a photo</Text>
    </Pressable>;
  }
  return <View style={styles.photoCard}>
    <View style={styles.photoText}>
      <Text style={styles.photoTitle}>Fill amounts from a photo</Text>
      <Text style={styles.choiceDetail}>Lay out what you bought and snap it. We’ll count what we can see.</Text>
    </View>
    {working ? <View accessibilityLiveRegion="polite" style={styles.photoWorking}>
      <ActivityIndicator color={colors.primary} size="small" />
      <Text style={styles.photoWorkingText}>Reading your photo…</Text>
    </View> : <View style={styles.photoButtons}>
      {choices.map(({ source, label, icon }) => <Pressable key={source} accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={() => onPick(source)}
        style={({ pressed }) => [styles.photoButton, (pressed || busy) && styles.pressed]}>
        <SymbolView name={icon} tintColor={colors.primary} size={16} weight="semibold" />
        <Text style={styles.photoButtonText}>{label}</Text>
      </Pressable>)}
    </View>}
  </View>;
}

/** Review purchases before they are added to the pantry. */
export default function GroceryTransferSheet({ transfer, busy }: { transfer: GroceryTransferApi; busy: boolean }) {
  const { drafts, updateDraft } = transfer;
  const count = drafts.filter((draft) => !draft.skipped).length;
  const working = busy || transfer.photoBusy;
  // Loading can be left at any time; saving and photo reading finish first.
  const canClose = transfer.loading || !working;
  const insets = useSafeAreaInsets();
  const close = () => { if (canClose) transfer.close(); };

  return <Modal visible={transfer.isOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <View style={styles.screen}>
      <SheetHeader tone="groceries" title="Add to pantry"
        subtitle={transfer.loading ? undefined : `${drafts.length} ${drafts.length === 1 ? "item" : "items"} from your trip`}
        left={{ label: "Cancel", accessibilityLabel: "Cancel adding to pantry", disabled: !canClose, onPress: close }}
        right={{ label: "Add", accessibilityLabel: `Add ${count} ${count === 1 ? "item" : "items"} to pantry`, busy, disabled: count === 0 || transfer.loading || transfer.photoBusy,
          onPress: () => void transfer.confirm() }} />
      {transfer.loading ? <View accessibilityLiveRegion="polite" style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.photoWorkingText}>Getting your items ready…</Text>
      </View> : <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          Check the amounts and where each one goes. Staples you may already have and items without an amount are skipped.
        </Text>
        <PhotoFill busy={working} working={transfer.photoBusy} onPick={(source) => void transfer.fillFromPhoto(source)} />
        {transfer.photoNote ? <Banner tone="info">{transfer.photoNote}</Banner> : null}
        {transfer.error ? <Banner>{transfer.error}</Banner> : null}
        {drafts.map((draft) => {
          const matches = matchingItems(draft, transfer.pantryItems);
          // Changing the unit, place or date makes it a different lot, so it goes back to a new item.
          const asNew = { action: "create" as const, pantryItemId: null };
          return <View key={draft.lineKey} style={[styles.card, draft.skipped && styles.skippedCard]}>
            <View style={styles.cardTitle}>
              <FoodTile name={draft.name} tone="groceries" size={40} />
              <Text accessibilityRole="header" numberOfLines={2} style={styles.name}>{draft.name}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={draft.skipped ? `Add ${draft.name} to pantry` : `Skip ${draft.name}`}
                disabled={working} hitSlop={8} onPress={() => updateDraft(draft.lineKey, { skipped: !draft.skipped })}
                style={({ pressed }) => [styles.skip, draft.skipped && styles.skipOff, pressed && styles.pressed]}>
                <Text style={[styles.skipText, draft.skipped && styles.skipTextOff]}>{draft.skipped ? "Add" : "Skip"}</Text>
              </Pressable>
            </View>
            {draft.skipped ? null : <>
            <View style={formStyles.row}>
              <Field label="Quantity" style={formStyles.grow}>
                <FormInput accessibilityLabel={`${draft.name} quantity`} editable={!working} keyboardType="decimal-pad" maxLength={100}
                  onChangeText={(quantity) => updateDraft(draft.lineKey, { quantity })} placeholder="e.g. 2" value={draft.quantity} />
              </Field>
              <Field label="Unit" style={formStyles.grow}>
                <OptionPicker tone="groceries" label={`${draft.name} unit`} title="Unit" value={draft.unit} options={commonPantryUnits} disabled={working}
                  placeholder="None" noneLabel="No unit" allowCustom autoCapitalize="none" customPlaceholder="e.g. sprigs"
                  onChange={(unit) => updateDraft(draft.lineKey, { unit, ...asNew })} />
              </Field>
            </View>
            <Field label="Location">
              <OptionPicker tone="groceries" label={`${draft.name} location`} title="Where is it kept?" value={draft.location ?? ""} options={commonPantryLocations}
                disabled={working} placeholder="Not set" noneLabel="Not set" allowCustom maxLength={60} customPlaceholder="e.g. Garage shelf"
                onChange={(location) => updateDraft(draft.lineKey, { location: location || null, ...asNew })} />
            </Field>
            <Field label="Expires">
              <ExpirationDateField value={transferUseBy(draft, transfer.pantryItems)} isEstimate={draft.action === "create" && draft.expiresOn === null} disabled={working}
                onChange={(expiresOn) => updateDraft(draft.lineKey, { expiresOn, ...asNew })} />
            </Field>
            {matches.length ? <View accessibilityRole="radiogroup" style={styles.matches}>
              <Text style={styles.matchesTitle}>Already in your pantry</Text>
              <Choice label="Add as a new item" selected={draft.action === "create"} disabled={working}
                onPress={() => updateDraft(draft.lineKey, asNew)} />
              {matches.map((item) => <Choice key={item.id} label={`Add to your ${item.name}`} detail={`Has ${amount(item) || "some"} now`}
                selected={draft.pantryItemId === item.id} disabled={working}
                onPress={() => updateDraft(draft.lineKey, { action: "merge", pantryItemId: item.id })} />)}
            </View> : null}
            </>}
          </View>;
        })}
      </ScrollView>}
      {transfer.askingConsent ? <AiConsentSheet onAllow={transfer.allowPhotos} onClose={transfer.closeConsent} /> : null}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  loading: { alignItems: "center", flex: 1, gap: 12, justifyContent: "center", paddingBottom: 80 },
  content: { gap: 12, padding: 16, paddingBottom: 32 },
  intro: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, gap: 14, padding: 16 },
  skippedCard: { backgroundColor: colors.background },
  cardTitle: { alignItems: "center", flexDirection: "row", gap: 12 },
  skip: { alignItems: "center", borderColor: "#cfc9ba", borderRadius: 17, borderWidth: 1, justifyContent: "center", minHeight: 34, minWidth: 60, paddingHorizontal: 14 },
  skipOff: { backgroundColor: colors.primary, borderColor: colors.primary },
  skipText: { color: colors.primary, fontFamily: sansFont, fontSize: 14, fontWeight: "700" },
  skipTextOff: { color: colors.onPrimary },
  name: { color: colors.text, flex: 1, fontFamily: serifFont, fontSize: 19, fontWeight: "700", lineHeight: 24 },
  grow: { flex: 1 },
  matches: { backgroundColor: "#dfe9da", borderRadius: 18, gap: 2, padding: 12 },
  matchesTitle: { color: colors.label, fontFamily: sansFont, fontSize: 13, fontWeight: "600", marginBottom: 4 },
  choice: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 44, paddingVertical: 4 },
  pressed: { opacity: 0.6 },
  radio: { alignItems: "center", borderColor: "#b9c7b6", borderRadius: 10, borderWidth: 1.5, height: 20, justifyContent: "center", width: 20 },
  radioSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceLabel: { color: colors.text, fontFamily: sansFont, fontSize: 16 },
  photoOpen: {
    alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.primarySoft, borderRadius: 22, flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 16,
  },
  photoCard: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, gap: 12, padding: 16 },
  photoText: { gap: 2 },
  photoTitle: { color: colors.text, fontFamily: serifFont, fontSize: 18, fontWeight: "700" },
  photoButtons: { flexDirection: "row", gap: 10 },
  photoButton: {
    alignItems: "center", backgroundColor: colors.primarySoft, borderRadius: 22, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 44,
  },
  photoButtonText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  photoWorking: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "center", minHeight: 44 },
  photoWorkingText: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15 },
  choiceDetail: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13 },
});
