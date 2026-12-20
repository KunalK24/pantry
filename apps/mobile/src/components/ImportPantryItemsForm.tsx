import { isPantryItem, type PantryItem } from "@pantry/shared/pantry";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, postJson } from "@/api/client";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import { isPantryExtractionResponse, type PantrySuggestion } from "@/pantry/extraction";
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
  selected: boolean;
  error: string | null;
};

export default function ImportPantryItemsForm({ token, onCreated, onUnauthorized }: {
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
        selected: true, error: null,
      })));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to extract pantry items.");
    } finally {
      busyRef.current = false;
      setExtracting(false);
    }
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

  return <View style={styles.form}>
    <Text style={styles.heading}>{rows === null ? "Pantry photo" : "Review items"}</Text>
    {rows === null ? <>
      <Text style={styles.hint}>Choose a photo of your groceries. Review the suggestions before adding anything.</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void selectPhoto("library")} style={styles.secondary}>
          <Text style={styles.secondaryText}>Choose photo</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void selectPhoto("camera")} style={styles.secondary}>
          <Text style={styles.secondaryText}>Take photo</Text>
        </Pressable>
      </View>
      {photo ? <View style={styles.preview}>
        <Image accessibilityLabel="Selected pantry photo" source={{ uri: photo.uri }} style={styles.photo} />
        <Text style={styles.hint}>Photo ready ({(photo.bytes / (1024 * 1024)).toFixed(1)} MiB)</Text>
      </View> : null}
      {preparing ? <Text style={styles.hint}>Preparing photo…</Text> : null}
      {extracting ? <Text style={styles.hint}>Extracting can take up to 90 seconds. Keep Pantry open.</Text> : null}
    </> : <>
      <Text style={styles.hint}>Check every suggestion. Edit or remove items, then select the ones to save.</Text>
      {rows.length === 0 ? <Text style={styles.hint}>No suggestions remain. Choose another photo or return to your pantry.</Text> : null}
      {rows.map((row, index) => <View key={row.id} style={styles.row}>
        <View style={styles.actions}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.selected }} disabled={busy}
            onPress={() => updateRow(row.id, { selected: !row.selected })} style={styles.checkbox}>
            <Text style={styles.secondaryText}>{row.selected ? "☑" : "☐"} Add item {index + 1}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy}
            onPress={() => setRows((current) => current?.filter((item) => item.id !== row.id) ?? null)}>
            <Text style={styles.remove}>Remove</Text>
          </Pressable>
        </View>
        <TextInput accessibilityLabel={`Suggestion ${index + 1} name`} editable={!busy} maxLength={200}
          onChangeText={(name) => updateRow(row.id, { name })} placeholder="Name" style={styles.input} value={row.name} />
        <View style={styles.actions}>
          <TextInput accessibilityLabel={`Suggestion ${index + 1} quantity`} editable={!busy} maxLength={100}
            onChangeText={(quantity) => updateRow(row.id, { quantity })} placeholder="Quantity" style={[styles.input, styles.half]} value={row.quantity} />
          <TextInput accessibilityLabel={`Suggestion ${index + 1} unit`} editable={!busy} maxLength={100}
            onChangeText={(unit) => updateRow(row.id, { unit })} placeholder="Unit" style={[styles.input, styles.half]} value={row.unit} />
        </View>
        {row.error ? <Text accessibilityRole="alert" style={styles.error}>{row.error}</Text> : null}
      </View>)}
      {saving ? <Text style={styles.hint}>Saving {progress} of {rows.filter((row) => row.selected).length} selected items…</Text> : null}
    </>}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
    <View style={styles.actions}>
      {rows === null ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void extract()} style={styles.primary}>
        {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Review items</Text>}
      </Pressable> : <>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setPhoto(null); setRows(null); setError(null); setNotice(null); }} style={styles.secondary}>
          <Text style={styles.secondaryText}>Choose another photo</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy || !rows.some((row) => row.selected)} onPress={() => void saveSelected()} style={styles.primary}>
          {saving ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>Save selected</Text>}
        </Pressable>
      </>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  heading: { color: "#244c38", fontFamily: serifFont, fontSize: 22, fontWeight: "700", marginTop: 16 },
  hint: { color: "#526354", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  secondary: { borderColor: "#35644f", borderRadius: 9, borderWidth: 1, padding: 10 },
  secondaryText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  primary: { backgroundColor: "#35644f", borderRadius: 9, minHeight: 44, justifyContent: "center", padding: 10 },
  primaryText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
  preview: { gap: 8 },
  photo: { borderRadius: 9, height: 180, width: 180 },
  row: { borderColor: "#d8e4d9", borderRadius: 9, borderWidth: 1, gap: 8, padding: 12 },
  checkbox: { minHeight: 40, justifyContent: "center" },
  input: { borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 44, paddingHorizontal: 10 },
  half: { flex: 1 },
  remove: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, padding: 8 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  notice: { color: "#244c38", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
