import { Link } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import CreateRecipeScreen from "@/components/CreateRecipeScreen";
import { isRecipeImportResponse, type RecipeImportResponse } from "@/recipes/import";

const IMPORT_TIMEOUT_MS = 100_000;
type ImportMode = "text" | "url";

export default function ImportRecipeScreen({ session }: { session: Session }) {
  const { clearSession } = useAuth();
  const [mode, setMode] = useState<ImportMode>("text");
  const [sourceText, setSourceText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [draft, setDraft] = useState<RecipeImportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);

  async function importSource() {
    if (loadingRef.current) return;
    const source = mode === "text" ? sourceText.trim() : sourceUrl.trim();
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
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await postJson("/api/recipe-imports", mode === "text"
        ? { type: "text", text: source }
        : { type: "url", url: source }, isRecipeImportResponse, session.token, IMPORT_TIMEOUT_MS);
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
        <Link href="/recipes" asChild>
          <Pressable accessibilityRole="button" disabled={loading}><Text style={styles.link}>← Recipe book</Text></Pressable>
        </Link>
        <Text style={styles.title}>Import recipe</Text>
        <Text style={styles.hint}>Import from text or a link, review the result, then save it to your recipe book.</Text>
        <View style={styles.row}>
          {(["text", "url"] as const).map((option) => <Pressable key={option} accessibilityRole="button"
            accessibilityState={{ selected: mode === option }} disabled={loading}
            onPress={() => { setMode(option); setError(null); }}
            style={[styles.choice, mode === option && styles.selectedChoice]}>
            <Text style={mode === option ? styles.selectedText : styles.choiceText}>{option === "text" ? "Text" : "URL"}</Text>
          </Pressable>)}
        </View>
        {mode === "text" ? <>
          <Text style={styles.label}>Recipe text</Text>
          <TextInput accessibilityLabel="Recipe text to import" editable={!loading} maxLength={20_000} multiline
            onChangeText={setSourceText} placeholder="Paste ingredients and instructions" style={[styles.input, styles.multiline]}
            textAlignVertical="top" value={sourceText} />
        </> : <>
          <Text style={styles.label}>Recipe URL</Text>
          <TextInput accessibilityLabel="Recipe URL to import" autoCapitalize="none" autoCorrect={false}
            editable={!loading} keyboardType="url" maxLength={2048} onChangeText={setSourceUrl}
            placeholder="https://example.com/recipe" style={styles.input} value={sourceUrl} />
        </>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {loading ? <Text style={styles.hint}>Importing can take up to 90 seconds. Keep Pantry open.</Text> : null}
        <Pressable accessibilityRole="button" disabled={loading} onPress={() => void importSource()} style={styles.action}>
          {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.actionText}>Import and review</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { gap: 14, padding: 24, paddingBottom: 40 },
  link: { color: "#35644f", fontSize: 16, fontWeight: "600", paddingVertical: 8 },
  title: { color: "#244c38", fontSize: 32, fontWeight: "700" },
  hint: { color: "#526354", fontSize: 15, lineHeight: 21 },
  row: { flexDirection: "row", gap: 8 },
  choice: { borderColor: "#aebfb0", borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  selectedChoice: { backgroundColor: "#35644f", borderColor: "#35644f" },
  choiceText: { color: "#35644f", fontSize: 15 },
  selectedText: { color: "#ffffff", fontSize: 15, fontWeight: "600" },
  label: { color: "#244c38", fontSize: 16, fontWeight: "600" },
  input: { backgroundColor: "#ffffff", borderColor: "#aebfb0", borderRadius: 9, borderWidth: 1, color: "#1e3325", fontSize: 16, minHeight: 48, padding: 12 },
  multiline: { minHeight: 220 },
  error: { color: "#a12f2f", fontSize: 15, lineHeight: 21 },
  action: { alignItems: "center", backgroundColor: "#35644f", borderRadius: 10, justifyContent: "center", minHeight: 48, padding: 12 },
  actionText: { color: "#ffffff", fontSize: 17, fontWeight: "700" },
});
