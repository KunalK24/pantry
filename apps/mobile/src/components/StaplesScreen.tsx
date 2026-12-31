import { isStaplesResponse, MAX_STAPLE_NAME, type StaplesResponse } from "@pantry/shared/staples";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, deleteJson, getJson, peekJson, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { Banner, FormButton, FormInput, FormSection, IconButton } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

const PATH = "/api/staples";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/pantry");
}

/** What the person always has at home. Recipes count these as on hand without a pantry item. */
export default function StaplesScreen({ session: { token } }: { session: Session }) {
  const { clearSession } = useAuth();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<StaplesResponse | null>(() => peekJson(PATH, isStaplesResponse, token));
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    let active = true;
    getJson(PATH, isStaplesResponse, token).then((loaded) => { if (active) setData(loaded); }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setLoadFailed(true);
    });
    return () => { active = false; };
  }, [clearSession, reload, token]);

  async function change(work: () => Promise<StaplesResponse>, done: string): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      setData(await work());
      AccessibilityInfo.announceForAccessibility(done);
      return true;
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      // Only the limit and blocked words have a message written for the person.
      else setError(caught instanceof ApiError && (caught.status === 409 || caught.status === 422 || caught.kind === "network") ? caught.message : "Your staples couldn’t be updated. Try again.");
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const add = (staple: string) => change(() => postJson(PATH, { name: staple }, isStaplesResponse, token), `${staple} added`);

  async function submit() {
    if (!/\p{L}/u.test(name)) setError("Enter an ingredient, such as sugar.");
    else if (await add(name.trim())) setName("");
  }

  return <View style={styles.screen}>
    <SheetHeader tone="pantry" foods={["oil", "jar"]} title="Staples" subtitle="Things you always have at home." left={{ label: "Done", accessibilityLabel: "Close staples", onPress: close }} />
    {error ? <View style={styles.error}><Banner>{error}</Banner></View> : null}
    {/* Each staple added makes the list longer, which would push the text box under the keyboard. */}
    <ScrollView ref={scrollRef} automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => { if (isTypingRef.current) scrollRef.current?.scrollToEnd(); }}>
      <Text style={styles.body}>Recipes count these as on hand, and grocery lists ask you to check before you buy.</Text>
      {!data ? loadFailed ? <>
        <Banner>Your staples couldn’t be loaded.</Banner>
        <FormButton label="Try again" variant="secondary" onPress={() => { setLoadFailed(false); setReload((value) => value + 1); }} />
      </> : <ActivityIndicator accessibilityLabel="Loading staples" color={colors.primary} /> : <>
        <FormSection title="Your staples" style={styles.list}>
          {data.staples.length ? data.staples.map((staple, index) => <View key={staple.id} style={[styles.row, index > 0 && styles.divider]}>
            <Text style={styles.name}>{staple.name}</Text>
            <IconButton icon={{ ios: "minus.circle", android: "do_not_disturb_on", web: "do_not_disturb_on" }} label={`Remove ${staple.name}`} tone="danger" disabled={busy}
              onPress={() => void change(() => deleteJson(`${PATH}/${encodeURIComponent(staple.id)}`, isStaplesResponse, token), `${staple.name} removed`)} />
          </View>) : <Text style={[styles.body, styles.empty]}>None yet. Add what you never run out of.</Text>}
        </FormSection>
        {data.suggestions.length ? <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.label}>Common staples</Text>
          <View style={styles.chips}>
            {data.suggestions.map((suggestion) => <Pressable key={suggestion} accessibilityRole="button" accessibilityLabel={`Add ${suggestion}`} accessibilityState={{ disabled: busy }}
              disabled={busy} onPress={() => void add(suggestion)} style={({ pressed }) => [styles.chip, (pressed || busy) && styles.dimmed]}>
              <Text style={styles.chipText}>+ {suggestion}</Text>
            </Pressable>)}
          </View>
        </View> : null}
        <View style={styles.group}>
          <Text style={styles.label}>Add something else</Text>
          <View style={styles.addRow}>
            <FormInput accessibilityLabel="Add something else" autoCorrect={false} maxLength={MAX_STAPLE_NAME} onChangeText={(value) => { setName(value); setError(null); }}
              onFocus={() => { isTypingRef.current = true; }} onBlur={() => { isTypingRef.current = false; }} onSubmitEditing={() => void submit()} placeholder="Such as sugar" returnKeyType="done" style={styles.input} value={name} />
            <FormButton label="Add" busy={busy} onPress={() => void submit()} />
          </View>
          <Text style={styles.hint}>Be specific: Salt doesn’t cover kosher salt. Water always counts.</Text>
        </View>
      </>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 20, padding: 20 },
  error: { paddingHorizontal: 20, paddingTop: 16 },
  body: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
  list: { gap: 0, paddingVertical: 4 },
  empty: { paddingVertical: 12 },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 50, paddingVertical: 8 },
  divider: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  name: { color: colors.text, flex: 1, fontFamily: sansFont, fontSize: 16, lineHeight: 21 },
  group: { gap: 8 },
  label: { color: colors.label, fontFamily: sansFont, fontSize: 14, fontWeight: "700", paddingHorizontal: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: colors.surface, borderColor: colors.fieldBorder, borderRadius: 20, borderWidth: 1, justifyContent: "center", minHeight: 40, paddingHorizontal: 14 },
  chipText: { color: colors.primary, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  addRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  input: { flex: 1 },
  hint: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  dimmed: { opacity: 0.5 },
});
