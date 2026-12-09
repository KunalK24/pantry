import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError, deleteNoContent, postFormJson } from "@/api/client";
import { useAuth } from "@/auth/session";
import RecipeCover from "@/components/RecipeCover";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import type { RecipeDetail } from "@/recipes/recipe";
import { sansFont, serifFont } from "@/theme/typography";

const COVER_UPLOAD_TIMEOUT_MS = 60_000;
type ImageResponse = { imageUrl: string };
const isImageResponse = (value: unknown): value is ImageResponse =>
  typeof value === "object" && value !== null && "imageUrl" in value && typeof value.imageUrl === "string";

export default function RecipeCoverEditor({ recipe, token, onBusyChange, onSelectionChange }: {
  recipe: RecipeDetail;
  token: string;
  onBusyChange: (busy: boolean) => void;
  onSelectionChange: (selected: boolean) => void;
}) {
  const { clearSession } = useAuth();
  const [imageUrl, setImageUrl] = useState(recipe.imageUrl);
  const [selectedCover, setSelectedCover] = useState<PreparedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [coverVersion, setCoverVersion] = useState(0);
  const busyRef = useRef(false);

  function updateSelection(photo: PreparedPhoto | null) {
    setSelectedCover(photo);
    onSelectionChange(photo !== null);
  }

  async function chooseCover(source: "library" | "camera") {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange(true);
    setStatus("Preparing photo…");
    setError(null);
    setNotice(null);
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setError("Allow camera access in Settings to take a cover photo."); return; }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error("No photo was selected. Try again.");
      updateSelection(await prepareImportPhoto(asset.uri, asset.width, asset.height));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to prepare this photo.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange(false);
      setStatus(null);
    }
  }

  async function uploadCover() {
    if (!selectedCover || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange(true);
    setStatus("Uploading cover photo…");
    setError(null);
    setNotice(null);
    const path = `/api/recipes/${encodeURIComponent(recipe.id)}/image` as const;
    try {
      const form = new FormData();
      // React Native FormData accepts a local URI file part; DOM's Blob type omits this native shape.
      form.append("file", { uri: selectedCover.uri, name: "cover.jpg", type: "image/jpeg" } as unknown as Blob);
      const result = await postFormJson(path, form, isImageResponse, token, COVER_UPLOAD_TIMEOUT_MS);
      if (result.imageUrl !== `/api/recipes/${recipe.id}/image`) {
        throw new ApiError("invalid-response", "Pantry returned an unexpected image path.");
      }
      setImageUrl(result.imageUrl);
      setCoverVersion((current) => current + 1);
      updateSelection(null);
      setNotice("Cover photo saved.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(caught instanceof ApiError && caught.status === 404 ? "Recipe no longer exists." :
        caught instanceof Error ? caught.message : "Unable to upload the cover photo.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange(false);
      setStatus(null);
    }
  }

  async function removeCover() {
    if (!imageUrl || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange(true);
    setStatus("Removing cover photo…");
    setError(null);
    setNotice(null);
    try {
      await deleteNoContent(`/api/recipes/${encodeURIComponent(recipe.id)}/image`, token);
      setImageUrl(null);
      updateSelection(null);
      setCoverVersion((current) => current + 1);
      setNotice("Cover photo removed.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(caught instanceof ApiError && caught.status === 404 ? "Recipe no longer exists." :
        caught instanceof Error ? caught.message : "Unable to remove the cover photo.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange(false);
      setStatus(null);
    }
  }

  function confirmRemoveCover() {
    if (!imageUrl || busyRef.current) return;
    Alert.alert("Remove cover photo?", `Remove the cover photo from ${recipe.name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { void removeCover(); } },
    ]);
  }

  return <View style={styles.section}>
    <Text style={styles.heading}>Cover photo</Text>
    <RecipeCover recipe={{ id: recipe.id, name: recipe.name, imageUrl }} token={token} large refreshKey={coverVersion} />
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void chooseCover("library")} style={styles.action}>
        <Text style={styles.actionText}>Choose photo</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void chooseCover("camera")} style={styles.action}>
        <Text style={styles.actionText}>Take photo</Text>
      </Pressable>
      {imageUrl ? <Pressable accessibilityRole="button" disabled={busy} onPress={confirmRemoveCover} style={styles.action}>
        <Text style={styles.removeText}>Remove cover</Text>
      </Pressable> : null}
    </View>
    {selectedCover ? <View style={styles.preview}>
      <Image accessibilityLabel="Selected cover photo" source={{ uri: selectedCover.uri }} style={styles.previewImage} />
      <Text style={styles.hint}>Selected photo ({(selectedCover.bytes / (1024 * 1024)).toFixed(1)} MiB)</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void uploadCover()} style={styles.save}>
          {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.saveText}>Save cover photo</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => updateSelection(null)} style={styles.action}>
          <Text style={styles.actionText}>Discard selection</Text>
        </Pressable>
      </View>
    </View> : null}
    {status ? <Text style={styles.hint}>{status}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" style={styles.hint}>{notice}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { backgroundColor: "#ffffff", borderColor: "#e1e7df", borderRadius: 12, borderWidth: 1, gap: 10, padding: 14 },
  heading: { color: "#244c38", fontFamily: serifFont, fontSize: 22, fontWeight: "700" },
  actions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { borderColor: "#35644f", borderRadius: 10, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  actionText: { color: "#35644f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  removeText: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  preview: { gap: 8 },
  previewImage: { borderRadius: 9, height: 180, width: 180 },
  hint: { color: "#526354", fontFamily: sansFont, fontSize: 14 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  save: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  saveText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "700" },
});
