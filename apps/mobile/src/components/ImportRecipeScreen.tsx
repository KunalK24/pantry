import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CreateRecipeScreen from "@/components/CreateRecipeScreen";
import { isRecipeImportResponse, type RecipeImportResponse } from "@/recipes/import";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import { sansFont, serifFont } from "@/theme/typography";

const IMPORT_TIMEOUT_MS = 100_000;
type ImportMode = "text" | "url" | "photo";

export default function ImportRecipeScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [mode, setMode] = useState<ImportMode>("text");
  const [sourceText, setSourceText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [draft, setDraft] = useState<RecipeImportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const preparingRef = useRef(false);
  const busy = loading || preparing;
  const sourceReady = mode === "text" ? sourceText.trim().length > 0
    : mode === "url" ? sourceUrl.trim().length > 0 : photo !== null;

  async function selectPhoto(source: "library" | "camera") {
    if (loadingRef.current || preparingRef.current) return;
    preparingRef.current = true;
    setPreparing(true);
    setError(null);
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError("Allow camera access in Settings to take a recipe photo."); return;
        }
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
      preparingRef.current = false;
      setPreparing(false);
    }
  }

  async function importSource() {
    if (loadingRef.current || preparingRef.current) return;
    const source = mode === "text" ? sourceText.trim() : mode === "url" ? sourceUrl.trim() : "";
    if (mode === "text" && (!source || source.length > 20_000)) {
      setError("Paste recipe text of up to 20,000 characters."); return;
    }
    if (mode === "url") {
      let valid = false;
      try {
        const url = new URL(source);
        valid = source.length <= 2048 && (url.protocol === "http:" || url.protocol === "https:");
      } catch { /* Invalid URL. */ }
      if (!valid) { setError("Enter an http or https recipe URL of up to 2,048 characters."); return; }
    }
    let body: { type: "text"; text: string } | { type: "url"; url: string } |
      { type: "image"; image: { mimeType: "image/jpeg"; data: string } };
    if (mode === "text") body = { type: "text", text: source };
    else if (mode === "url") body = { type: "url", url: source };
    else {
      if (!photo) { setError("Choose or take a recipe photo first."); return; }
      body = { type: "image", image: { mimeType: "image/jpeg", data: photo.data } };
    }
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await postJson("/api/recipe-imports", body, isRecipeImportResponse, session.token, IMPORT_TIMEOUT_MS);
      setDraft(result);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to import this recipe.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  if (draft) return <CreateRecipeScreen session={session} importDraft={draft.draft}
    imageCandidateAvailable={draft.imageCandidate !== null} onBack={() => setDraft(null)} />;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="Close import recipe" disabled={busy} onPress={() => router.dismissTo("/recipes")}>
          <Text style={styles.link}>Done</Text>
        </Pressable>
        <Text style={styles.title}>Import recipe</Text>
        <Text style={styles.hint}>Import from text, a link, or a photo. Review the result before saving it to your recipe book.</Text>
        <View style={styles.row}>
          {(["text", "url", "photo"] as const).map((option) => <Pressable key={option} accessibilityRole="button"
            accessibilityState={{ selected: mode === option }} disabled={busy}
            onPress={() => { setMode(option); setError(null); }}
            style={[styles.choice, mode === option && styles.selectedChoice]}>
            <Text style={mode === option ? styles.selectedText : styles.choiceText}>{option === "text" ? "Text" : option === "url" ? "URL" : "Photo"}</Text>
          </Pressable>)}
        </View>
        {mode === "text" ? <>
          <Text style={styles.label}>Recipe text</Text>
          <TextInput accessibilityLabel="Recipe text to import" editable={!busy} maxLength={20_000} multiline
            onChangeText={setSourceText} placeholder="Paste ingredients and instructions" style={[styles.input, styles.multiline]}
            textAlignVertical="top" value={sourceText} />
        </> : mode === "url" ? <>
          <Text style={styles.label}>Recipe URL</Text>
          <TextInput accessibilityLabel="Recipe URL to import" autoCapitalize="none" autoCorrect={false}
            editable={!busy} keyboardType="url" maxLength={2048} onChangeText={setSourceUrl}
            placeholder="https://example.com/recipe" style={styles.input} value={sourceUrl} />
        </> : <>
          <Text style={styles.label}>Recipe photo</Text>
          <Text style={styles.hint}>Choose a clear photo of the ingredients and instructions. A smaller copy is sent for extraction.</Text>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void selectPhoto("library")} style={styles.photoButton}>
              <Text style={styles.link}>Choose photo</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void selectPhoto("camera")} style={styles.photoButton}>
              <Text style={styles.link}>Take photo</Text>
            </Pressable>
          </View>
          {photo ? <View style={styles.photoPreview}>
            <Image accessibilityLabel="Selected recipe photo" source={{ uri: photo.uri }} style={styles.photo} />
            <Text style={styles.hint}>Photo ready ({(photo.bytes / (1024 * 1024)).toFixed(1)} MiB)</Text>
          </View> : null}
        </>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {preparing ? <Text style={styles.hint}>Preparing photo…</Text> : null}
        {loading ? <Text style={styles.hint}>Importing can take up to 90 seconds. Keep Pantry open.</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy || !sourceReady} accessibilityState={{ disabled: busy || !sourceReady }} onPress={() => void importSource()} style={[styles.action, !sourceReady && styles.disabledAction]}>
          {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.actionText}>Import and review</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 14, padding: 24, paddingBottom: 40 },
  link: { color: "#35644f", fontFamily: sansFont, fontSize: 16, fontWeight: "600", paddingVertical: 8 },
  title: { color: "#244c38", fontFamily: serifFont, fontSize: 32, fontWeight: "700" },
  hint: { color: "#526354", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  selectedChoice: { backgroundColor: "#35644f", borderColor: "#35644f" },
  choiceText: { color: "#35644f", fontFamily: sansFont, fontSize: 15 },
  selectedText: { color: "#ffffff", fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  label: { color: "#244c38", fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  input: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontFamily: sansFont, fontSize: 16, minHeight: 48, padding: 12 },
  multiline: { minHeight: 220 },
  photoButton: { borderColor: "#35644f", borderRadius: 9, borderWidth: 1, padding: 12 },
  photoPreview: { gap: 8 },
  photo: { alignSelf: "flex-start", borderRadius: 9, height: 180, width: 180 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  action: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 48, padding: 12 },
  actionText: { color: "#ffffff", fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
  disabledAction: { opacity: 0.5 },
});
