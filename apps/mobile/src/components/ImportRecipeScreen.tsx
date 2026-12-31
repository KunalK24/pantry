import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { leaveRecipeScreen } from "@/navigation/back";
import AiConsentSheet from "@/components/AiConsentSheet";
import CreateRecipeScreen from "@/components/CreateRecipeScreen";
import SegmentedControl from "@/components/SegmentedControl";
import { Banner, FormButton, FormSection, formStyles, placeholderColor, FormInput } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { clearRecipeImportWork, getRecipeImportWork, isRecipeImportResponse, setRecipeImportWork, type RecipeEditorDraft, type RecipeImportResponse } from "@/recipes/import";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import { hasAiConsent, setAiConsent } from "@/privacy/ai-consent";
import { colors } from "@/theme/colors";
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
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askingConsent, setAskingConsent] = useState(false);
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
    leaveRecipeScreen();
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
    if (!hasAiConsent(session.user.id)) { setError(null); setAskingConsent(true); return; }
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const body = mode === "text" ? { type: "text" as const, text: source }
        : mode === "photo" ? { type: "image" as const, image: { mimeType: "image/jpeg" as const, data: photo!.data } }
        : { type: "url" as const, url: source };
      const result = await postJson("/api/recipe-imports", body, isRecipeImportResponse, session.token, IMPORT_TIMEOUT_MS);
      // Kept from this request: the address box can change before the draft is saved.
      setDraft({ ...result, draft: { ...result.draft, sourceUrl: body.type === "url" ? body.url : null } });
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

  function allowAndImport() {
    setAiConsent(session.user.id, true);
    setAskingConsent(false);
    void importSource();
  }

  function confirmDiscardImport() {
    Alert.alert("Discard this import?", "The source and any edits to the draft will be removed.", [
      { text: "Keep working", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: discard },
    ]);
  }

  const hasWork = Boolean(sourceText || sourceUrl || photo || draft);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ statusBarStyle: "light" }} />
      <SheetHeader isFullScreen tone="recipes" title="Import recipe"
        left={{ label: "Cancel", accessibilityLabel: "Close import recipe", disabled: busy, onPress: () => leaveRecipeScreen() }}
        right={{ label: "Import", accessibilityLabel: "Import and review", busy, disabled: !sourceReady, onPress: () => void importSource() }} />
      <ScrollView automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        {draft ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => setReviewing(true)} style={styles.resume}>
          <View style={styles.resumeText}>
            <Text style={styles.resumeTitle}>Draft ready</Text>
            <Text style={styles.resumeBody}>Return to the recipe you were reviewing.</Text>
          </View>
          <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} size={14} tintColor={colors.primary} weight="semibold" />
        </Pressable> : null}
        <Text style={styles.intro}>Paste text, share a link to a recipe, YouTube video or Short, or snap a photo. You can check everything before it’s saved.</Text>
        <SegmentedControl tone="recipes" options={[{ value: "text", label: "Text" }, { value: "url", label: "Link" }, { value: "photo", label: "Photo" }]}
          value={mode} onChange={(option) => { if (!busy) { setMode(option); setError(null); } }} />
        {mode === "text" ? <FormSection>
          <TextInput accessibilityLabel="Recipe text to import" editable={!busy} maxLength={20_000} multiline
            onChangeText={setSourceText} placeholder="Paste ingredients and instructions" placeholderTextColor={placeholderColor}
            style={styles.textSource} textAlignVertical="top" value={sourceText} />
        </FormSection> : mode === "url" ? <FormSection hint="Works with most recipe sites, and public YouTube videos and Shorts up to 20 minutes long.">
          <FormInput accessibilityLabel="Recipe URL to import" autoCapitalize="none" autoCorrect={false}
            editable={!busy} keyboardType="url" maxLength={2048} onChangeText={setSourceUrl}
            placeholder="https://" value={sourceUrl} />
        </FormSection> : <FormSection hint="Use a clear photo of the ingredients and steps. A smaller copy is sent for reading.">
          {photo ? <View style={styles.photoPreview}>
            <Image accessibilityLabel="Selected recipe photo" source={{ uri: photo.uri }} style={styles.photo} />
            <Text style={formStyles.hint}>Photo ready ({(photo.bytes / (1024 * 1024)).toFixed(1)} MiB)</Text>
          </View> : null}
          <View style={formStyles.row}>
            <View style={formStyles.grow}><FormButton label={photo ? "Choose another" : "Choose photo"} variant="secondary" disabled={busy} onPress={() => void selectPhoto("library")} /></View>
            <View style={formStyles.grow}><FormButton label="Take photo" variant="secondary" disabled={busy} onPress={() => void selectPhoto("camera")} /></View>
          </View>
        </FormSection>}
        {error ? <Banner>{error}</Banner> : null}
        {preparing ? <Text style={formStyles.hint}>Preparing source…</Text> : null}
        {loading ? <Banner tone="info">Importing can take up to 90 seconds. Keep Pantry open.</Banner> : null}
        {hasWork ? <Pressable accessibilityRole="button" disabled={busy} onPress={confirmDiscardImport} style={styles.discard}>
          <Text style={styles.discardText}>Discard import</Text>
        </Pressable> : null}
      </ScrollView>
      {askingConsent ? <AiConsentSheet onAllow={allowAndImport} onClose={() => setAskingConsent(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: 16, padding: 16, paddingBottom: 48 },
  intro: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  resume: { alignItems: "center", backgroundColor: colors.mustardSoft, borderRadius: 20, flexDirection: "row", gap: 12, padding: 14 },
  resumeText: { flex: 1, gap: 2 },
  resumeTitle: { color: colors.text, fontFamily: serifFont, fontSize: 16, fontWeight: "700" },
  resumeBody: { color: colors.text, fontFamily: sansFont, fontSize: 14 },
  textSource: { color: colors.text, fontFamily: sansFont, fontSize: 16, lineHeight: 22, minHeight: 240 },
  photoPreview: { alignItems: "center", gap: 8 },
  photo: { borderRadius: 12, height: 200, width: 200 },
  discard: { alignSelf: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  discardText: { color: colors.danger, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
});
