import { isPantryItem, type PantryItem } from "@pantry/shared/pantry";
import { estimateUseBy } from "@pantry/shared/shelf-life";
import * as ImagePicker from "expo-image-picker";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, postJson } from "@/api/client";
import AiConsentSheet from "@/components/AiConsentSheet";
import ExpirationDateField from "@/components/ExpirationDateField";
import { Banner, FormButton, FormSection, formStyles, IconButton, placeholderColor, FormInput } from "@/components/ui/form";
import OptionPicker from "@/components/ui/OptionPicker";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import { isPantryExtractionResponse, type PantrySuggestion } from "@/pantry/extraction";
import { commonPantryUnits } from "@/pantry/item";
import { hasAiConsent, setAiConsent } from "@/privacy/ai-consent";
import { localDateKey } from "@/recipes/cooking";
import { colors } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const IMPORT_TIMEOUT_MS = 100_000;
type DraftRow = {
  id: number;
  name: string;
  originalName: string;
  quantity: string;
  unit: string;
  originalUnit: string;
  details: Pick<PantrySuggestion, "brand" | "modifiers" | "packageQuantity" | "packageUnit">;
  /** Null until someone picks or clears a date, so the estimate is used. */
  expiresOn: string | null;
  selected: boolean;
  error: string | null;
};

function rowUseBy(row: DraftRow): string {
  return row.expiresOn ?? estimateUseBy(row, localDateKey(new Date()));
}

export default function ImportPantryItemsForm({ userId, token, onCreated, onUnauthorized }: {
  userId: string;
  token: string;
  onCreated: (items: PantryItem[]) => void;
  onUnauthorized: () => void;
}) {
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [rows, setRows] = useState<DraftRow[] | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [askingConsent, setAskingConsent] = useState(false);
  const busyRef = useRef(false);
  const busy = preparing || extracting || saving;

  async function selectPhoto(source: "library" | "camera") {
    if (busyRef.current) return;
    busyRef.current = true;
    setPreparing(true);
    setError(null);
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setError("Allow camera access in Settings to take a pantry photo."); return; }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error("No photo was selected. Try again.");
      setPhoto(await prepareImportPhoto(asset.uri, asset.width, asset.height));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to prepare this photo.");
    } finally {
      busyRef.current = false;
      setPreparing(false);
    }
  }

  async function extract() {
    if (busyRef.current) return;
    if (!photo) { setError("Choose or take a pantry photo first."); return; }
    if (!hasAiConsent(userId)) { setError(null); setAskingConsent(true); return; }
    busyRef.current = true;
    setExtracting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await postJson("/api/pantry-extractions", {
        type: "image", image: { mimeType: "image/jpeg", data: photo.data },
      }, isPantryExtractionResponse, token, IMPORT_TIMEOUT_MS);
      setRows(result.draft.items.map((item, id) => ({
        id, name: item.name, originalName: item.name,
        quantity: item.quantity ?? "", unit: item.unit ?? "", originalUnit: item.unit ?? "",
        details: {
          brand: item.brand, modifiers: item.modifiers,
          packageQuantity: item.packageQuantity, packageUnit: item.packageUnit,
        },
        expiresOn: null, selected: true, error: null,
      })));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to extract pantry items.");
    } finally {
      busyRef.current = false;
      setExtracting(false);
    }
  }

  function allowAndExtract() {
    setAiConsent(userId, true);
    setAskingConsent(false);
    void extract();
  }

  function updateRow(id: number, changes: Partial<DraftRow>) {
    setRows((current) => current?.map((row) => row.id === id ? { ...row, ...changes, error: null } : row) ?? null);
    setError(null);
  }

  async function saveSelected() {
    if (!rows || busyRef.current) return;
    const selected = rows.filter((row) => row.selected);
    if (!selected.length) { setError("Select at least one item to save."); return; }
    const invalid = selected.filter((row) => {
      const name = row.name.trim().replace(/\s+/gu, " ");
      return !name || name.length > 200 || row.quantity.trim().length > 100 || row.unit.trim().length > 100;
    });
    if (invalid.length) {
      const invalidIds = new Set(invalid.map((row) => row.id));
      setRows((current) => current?.map((row) => invalidIds.has(row.id)
        ? { ...row, error: "Enter a name up to 200 characters; quantity and unit may be up to 100 characters." } : row) ?? null);
      setError("Correct the highlighted items before saving.");
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setProgress(0);
    setError(null);
    setNotice(null);
    const created: PantryItem[] = [];
    const savedIds = new Set<number>();
    const failures = new Map<number, string>();
    let unauthorized = false;
    try {
      for (const [index, row] of selected.entries()) {
        try {
          const item = await postJson("/api/pantry-items", {
            name: row.name.trim().replace(/\s+/gu, " "),
            ...(row.quantity.trim() ? { quantity: row.quantity.trim() } : {}),
            ...(row.unit.trim() ? { unit: row.unit.trim() } : {}),
            expiresOn: rowUseBy(row) || null,
            ...(row.name.trim() === row.originalName.trim() ? {
              brand: row.details.brand,
              modifiers: row.details.modifiers,
            } : {}),
            ...(row.name.trim() === row.originalName.trim() && row.unit.trim() === row.originalUnit.trim() ? {
              packageQuantity: row.details.packageQuantity,
              packageUnit: row.details.packageUnit,
            } : {}),
          }, isPantryItem, token);
          created.push(item);
          savedIds.add(row.id);
        } catch (caught) {
          if (caught instanceof ApiError && caught.status === 401) {
            onUnauthorized();
            unauthorized = true;
            break;
          }
          failures.set(row.id, caught instanceof ApiError && caught.status === 409
            ? "Already in your pantry. Edit or remove this suggestion."
            : caught instanceof Error ? caught.message : "Unable to save this item.");
        }
        setProgress(index + 1);
      }
      if (unauthorized) return;
      if (created.length) {
        onCreated(created);
        setNotice(`${created.length} ${created.length === 1 ? "item" : "items"} added to your pantry.`);
      }
      setRows((current) => current?.filter((row) => !savedIds.has(row.id)).map((row) => ({
        ...row, error: failures.get(row.id) ?? row.error,
      })) ?? null);
      if (failures.size) setError(`${failures.size} ${failures.size === 1 ? "item needs" : "items need"} attention.`);
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  const selectedCount = rows?.filter((row) => row.selected).length ?? 0;
  const startOver = () => { setPhoto(null); setRows(null); setError(null); setNotice(null); };

  return <View style={styles.form}>
    {rows === null ? <>
      <Text style={styles.intro}>Snap your groceries or a shelf. You’ll check every suggestion before anything is added.</Text>
      {photo ? <View style={styles.previewCard}>
        <Image accessibilityLabel="Selected pantry photo" source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
        <View style={styles.previewFooter}>
          <Text style={formStyles.hint}>Photo ready · {(photo.bytes / (1024 * 1024)).toFixed(1)} MB</Text>
          <Pressable accessibilityRole="button" disabled={busy} hitSlop={8} onPress={() => setPhoto(null)}>
            <Text style={[styles.link, busy && styles.dimmed]}>Change</Text>
          </Pressable>
        </View>
      </View> : <View style={styles.sources}>
        <SourceButton icon={{ ios: "camera", android: "photo_camera", web: "photo_camera" }} label="Take photo" disabled={busy} onPress={() => void selectPhoto("camera")} />
        <SourceButton icon={{ ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" }} label="Choose photo" disabled={busy} onPress={() => void selectPhoto("library")} />
      </View>}
      {preparing ? <Status text="Preparing photo…" /> : null}
      {extracting ? <Status text="Reading your photo. This can take up to 90 seconds, so keep Pantry open." /> : null}
    </> : <>
      <Text style={styles.intro}>
        {rows.length ? "Untick anything you don’t want, and fix names, amounts or dates before adding." : "Nothing left to add. Choose another photo or close."}
      </Text>
      {rows.length ? <FormSection title={`Found ${rows.length} ${rows.length === 1 ? "item" : "items"}`}>
        {rows.map((row, index) => <View key={row.id} style={[styles.row, index > 0 && styles.rowDivider, !row.selected && styles.unselected]}>
          <View style={styles.rowTop}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Add ${row.name || `item ${index + 1}`}`} accessibilityState={{ checked: row.selected, disabled: busy }}
              disabled={busy} hitSlop={8} onPress={() => updateRow(row.id, { selected: !row.selected })} style={[styles.check, row.selected && styles.checkOn]}>
              {row.selected ? <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} size={12} tintColor={colors.onPrimary} weight="bold" /> : null}
            </Pressable>
            <TextInput accessibilityLabel={`Suggestion ${index + 1} name`} editable={!busy} maxLength={200} placeholderTextColor={placeholderColor}
              onChangeText={(name) => updateRow(row.id, { name })} placeholder="Name" style={styles.name} value={row.name} />
            <IconButton icon={{ ios: "xmark", android: "close", web: "close" }} label={`Remove ${row.name || `item ${index + 1}`}`} disabled={busy}
              onPress={() => setRows((current) => current?.filter((item) => item.id !== row.id) ?? null)} />
          </View>
          <View style={[formStyles.row, styles.amounts]}>
            <FormInput accessibilityLabel={`Suggestion ${index + 1} quantity`} editable={!busy} maxLength={100} keyboardType="decimal-pad" onChangeText={(quantity) => updateRow(row.id, { quantity })} placeholder="Qty"
              style={styles.quantity} value={row.quantity} />
            <View style={formStyles.grow}>
              <OptionPicker label={`Suggestion ${index + 1} unit`} title="Unit" value={row.unit} options={commonPantryUnits} disabled={busy}
                placeholder="No unit" noneLabel="No unit" allowCustom autoCapitalize="none" customPlaceholder="e.g. sprigs" onChange={(unit) => updateRow(row.id, { unit })} />
            </View>
          </View>
          <View style={styles.expiry}>
            <Text style={formStyles.hint}>Use by</Text>
            <ExpirationDateField value={rowUseBy(row)} isEstimate={row.expiresOn === null} disabled={busy}
              onChange={(expiresOn) => updateRow(row.id, { expiresOn })} />
          </View>
          {row.error ? <Text accessibilityRole="alert" style={styles.rowError}>{row.error}</Text> : null}
        </View>)}
      </FormSection> : null}
      {saving ? <Status text={`Adding ${progress} of ${selectedCount}…`} /> : null}
    </>}
    {error ? <Banner>{error}</Banner> : null}
    {notice ? <Banner tone="info">{notice}</Banner> : null}
    <View style={styles.footer}>
      {rows === null
        ? <FormButton label="Find items" busy={extracting} disabled={!photo || busy} onPress={() => void extract()} />
        : <>
          {rows.length ? <FormButton label={selectedCount ? `Add ${selectedCount} to pantry` : "Add to pantry"} busy={saving}
            disabled={busy || !selectedCount} onPress={() => void saveSelected()} /> : null}
          <FormButton label="Choose another photo" variant="secondary" disabled={busy} onPress={startOver} />
        </>}
    </View>
    {askingConsent ? <AiConsentSheet onAllow={allowAndExtract} onClose={() => setAskingConsent(false)} /> : null}
  </View>;
}

function SourceButton({ icon, label, disabled, onPress }: { icon: SymbolViewProps["name"]; label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.source, disabled && styles.dimmed, pressed && styles.pressed]}>
    <View style={styles.sourceIcon}><SymbolView name={icon} size={22} tintColor={colors.warning} /></View>
    <Text style={styles.sourceText}>{label}</Text>
  </Pressable>;
}

function Status({ text }: { text: string }) {
  return <View accessibilityLiveRegion="polite" style={styles.status}>
    <ActivityIndicator color={colors.primary} />
    <Text style={[formStyles.hint, formStyles.grow]}>{text}</Text>
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  intro: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  sources: { flexDirection: "row", gap: 12 },
  source: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, flex: 1, gap: 10, paddingVertical: 22 },
  sourceIcon: { alignItems: "center", backgroundColor: colors.mustardSoft, borderRadius: 24, height: 48, justifyContent: "center", width: 48 },
  sourceText: { color: colors.text, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  previewCard: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  photo: { aspectRatio: 4 / 3, backgroundColor: colors.surfaceMuted, width: "100%" },
  previewFooter: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", padding: 12 },
  link: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  status: { alignItems: "center", flexDirection: "row", gap: 10, paddingHorizontal: 4 },
  row: { gap: 10 },
  rowDivider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  unselected: { opacity: 0.55 },
  rowTop: { alignItems: "center", flexDirection: "row", gap: 10 },
  check: {
    alignItems: "center", borderColor: "#b9c7b6", borderRadius: 7, borderWidth: 1.5, height: 22, justifyContent: "center", width: 22,
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  name: { color: colors.text, flex: 1, fontFamily: serifFont, fontSize: 18, fontWeight: "600", minHeight: 36, paddingVertical: 4 },
  amounts: { paddingLeft: 32 },
  expiry: { gap: 6, paddingLeft: 32 },
  quantity: { minWidth: 76, textAlign: "center" },
  rowError: { color: colors.danger, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingLeft: 32 },
  footer: { gap: 10 },
  dimmed: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});
