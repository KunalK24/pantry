import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CreateRecipeScreen from "@/components/CreateRecipeScreen";
import { clearRecipeImportWork, getRecipeImportWork, isRecipeImportResponse, setRecipeImportWork, type RecipeEditorDraft, type RecipeImportResponse } from "@/recipes/import";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import { sansFont, serifFont } from "@/theme/typography";

const IMPORT_TIMEOUT_MS = 100_000;
type ImportMode = "text" | "url" | "photo";

export default function ImportRecipeScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const sessionKey = `${session.user.id}:${session.token}`;
  const [saved] = useState(() => getRecipeImportWork(sessionKey));
  const [mode, setMode] = useState<ImportMode>(saved?.mode ?? "text");
  const [sourceText, setSourceText] = useState(saved?.sourceText ?? "");
  const [sourceUrl, setSourceUrl] = useState(saved?.sourceUrl ?? "");
  const [photo, setPhoto] = useState<PreparedPhoto | null>(saved?.photo ?? null);
  const [draft, setDraft] = useState<RecipeImportResponse | null>(saved?.response ?? null);
  const [reviewing, setReviewing] = useState(saved?.reviewing ?? false);
  const [edited, setEdited] = useState<RecipeEditorDraft | null>(saved?.edited ?? null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const preparingRef = useRef(false);
  const busy = loading || preparing;
  const sourceReady = mode === "text" ? sourceText.trim().length > 0
    : mode === "url" ? sourceUrl.trim().length > 0 : photo !== null;

  useEffect(() => {
    if (!sourceText && !sourceUrl && !photo && !draft) {
      clearRecipeImportWork(sessionKey);
      return;
    }
    setRecipeImportWork(sessionKey, { mode, sourceText, sourceUrl, photo, response: draft, reviewing, edited });
  }, [sessionKey, mode, sourceText, sourceUrl, photo, draft, reviewing, edited]);

  function discard() {
    clearRecipeImportWork(sessionKey);
    setMode("text");
    setSourceText("");
    setSourceUrl("");
    setPhoto(null);
    setDraft(null);
    setEdited(null);
    setReviewing(false);
    setConfirmDiscard(false);
    router.dismissTo("/recipes");
  }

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
    if (mode === "photo" && !photo) { setError("Choose or take a recipe photo first."); return; }
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const body = mode === "text" ? { type: "text" as const, text: source }
        : mode === "photo" ? { type: "image" as const, image: { mimeType: "image/jpeg" as const, data: photo!.data } }
        : { type: "url" as const, url: source };
      const result = await postJson("/api/recipe-imports", body, isRecipeImportResponse, session.token, IMPORT_TIMEOUT_MS);
      setDraft(result);
      setEdited(null);
      setReviewing(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError(caught instanceof Error ? caught.message : "Unable to import this recipe.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  if (draft && reviewing) return <CreateRecipeScreen session={session} importDraft={draft.draft}
    initialEditorDraft={edited} onEditorDraftChange={setEdited}
    onImportedSave={() => clearRecipeImportWork(sessionKey)}
    importNeedsInput={draft.status === "needs_input"}
    imageCandidateAvailable={draft.imageCandidate !== null} onBack={() => setReviewing(false)} />;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="Close import recipe" disabled={busy} onPress={() => router.dismissTo("/recipes")}>
          <Text style={styles.link}>Done</Text>
        </Pressable>
        {draft ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => setReviewing(true)}>
          <Text style={styles.link}>Return to edited draft</Text>
        </Pressable> : null}
        {(sourceText || sourceUrl || photo || draft) ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => setConfirmDiscard(true)}>
          <Text style={styles.error}>Discard import</Text>
        </Pressable> : null}
        {confirmDiscard ? <View style={styles.group}>
          <Text style={styles.hint}>Discard this import and its edits?</Text>
          <Pressable accessibilityRole="button" onPress={() => setConfirmDiscard(false)}><Text style={styles.link}>Keep working</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={discard}><Text style={styles.error}>Discard import</Text></Pressable>
        </View> : null}
        <Text style={styles.title}>Import recipe</Text>
        <Text style={styles.hint}>Import from text, a recipe link, a public YouTube Short, or a photo. Review the result before saving it to your recipe book.</Text>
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
          <Text style={styles.label}>Recipe or public YouTube Short URL</Text>
          <TextInput accessibilityLabel="Recipe URL to import" autoCapitalize="none" autoCorrect={false}
            editable={!busy} keyboardType="url" maxLength={2048} onChangeText={setSourceUrl}
            placeholder="https://youtube.com/shorts/..." style={styles.input} value={sourceUrl} />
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
        {preparing ? <Text style={styles.hint}>Preparing source…</Text> : null}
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
  group: { borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, gap: 8, padding: 12 },
  photo: { alignSelf: "flex-start", borderRadius: 9, height: 180, width: 180 },
  error: { color: "#a12f2f", fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  action: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 48, padding: 12 },
  actionText: { color: "#ffffff", fontFamily: sansFont, fontSize: 17, fontWeight: "700" },
  disabledAction: { opacity: 0.5 },
});
