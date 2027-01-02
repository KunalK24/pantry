import { isRecipeDetail, maxRecipeNoteLength, notePapers, type NotePaper, type RecipeNoteChange } from "@pantry/shared/recipe";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type GestureResponderEvent, type LayoutRectangle, type ScrollViewInstance } from "react-native";
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, patchJson } from "@/api/client";
import { useAuth } from "@/auth/session";
import { Banner } from "@/components/ui/form";
import { colors } from "@/theme/colors";
import { handwritingFont, sansFont } from "@/theme/typography";

const LINE_HEIGHT = 32;
const MAX_FONT_SCALE = 1.4;
/** Each paper lies a little differently, as if put down by hand. */
const PAPER_ANGLES = ["-1deg", "1deg", "-0.5deg"];
const SHEET_ANGLES = ["-4deg", "6deg"];
const LEAVE_MS = 240;

/** Opens something from where it was pressed: gives that place on the screen. */
function openFrom(onOpen: (from: LayoutRectangle) => void) {
  return ({ currentTarget }: GestureResponderEvent) => {
    if (typeof currentTarget !== "number") currentTarget.measureInWindow((x, y, width, height) => onOpen({ x, y, width, height }));
  };
}

/** Starts a note. Sits beside the recipe's other actions while there is room for one more. */
export function AddNoteButton({ onOpen }: { onOpen: (from: LayoutRectangle) => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Add a note" onPress={openFrom(onOpen)} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
    <SymbolView name={{ ios: "note.text", android: "sticky_note_2", web: "sticky_note_2" }} size={18} tintColor={colors.primary} />
    <Text style={styles.addText}>Add a note</Text>
  </Pressable>;
}

/** The notes as a small stack of paper, newest on top. The card below must come later, so it is drawn over the end of it. */
export function NoteStack({ notes, isOut, stackRef, onOpen }: {
  notes: string[]; /** While the papers are out on the screen, their place is empty. */ isOut: boolean; stackRef: RefObject<ComponentRef<typeof View> | null>; onOpen: (from: LayoutRectangle) => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={notes.length > 1 ? `Open my ${notes.length} notes` : "Open my note"} onPress={openFrom(onOpen)} ref={stackRef} style={[styles.stack, isOut && styles.out]}>
    {({ pressed }) => <>
      {notes.slice(1).map((_, index) => <View key={index} style={[styles.sheet, styles.under, { transform: [{ rotate: SHEET_ANGLES[index % SHEET_ANGLES.length] }] }]} />)}
      <View style={[styles.sheet, { transform: [{ translateY: pressed ? -4 : 0 }, { rotate: "1deg" }] }]}>
        <Text maxFontSizeMultiplier={1.2} numberOfLines={2} style={styles.stackText}>{notes[notes.length - 1].replace(/\s+/gu, " ")}</Text>
      </View>
    </>}
  </Pressable>;
}

/** Opens the notes while cooking, without taking room from the step. */
export function NotesButton({ onOpen }: { onOpen: (from: LayoutRectangle) => void }) {
  return <Pressable accessibilityRole="button" onPress={openFrom(onOpen)} hitSlop={8} style={({ pressed }) => [styles.notesButton, pressed && styles.pressed]}>
    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.notesButtonText}>Notes</Text>
  </Pressable>;
}

/** Every note out of its stack and over the screen, to read and write on, or one blank paper when `isNew`. Mount it to open it. */
export function NotesDialog({ recipeId, notes, isNew = false, from, stackRef, token, onChange, onOut, onClose }: {
  recipeId: string; notes: string[]; isNew?: boolean; token: string; onChange: (notes: string[]) => void;
  /** Where the papers come from, and go back to. */
  from: LayoutRectangle;
  /** Where a new note lands once it is saved. */
  stackRef?: RefObject<ComponentRef<typeof View> | null>;
  /** True once the papers are out on the screen, false when they go back. `onClose` follows when they are there. */
  onOut?: (isOut: boolean) => void;
  onClose: () => void;
}) {
  const { clearSession } = useAuth();
  const insets = useSafeAreaInsets();
  /** What has been typed on each paper, by its key. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const listHeight = useRef(0);
  const paperEnds = useRef<Record<string, number>>({});
  const writingKey = useRef<string | null>(null);
  const scrolled = useRef(0);
  /** Where the papers are going, once they are leaving. */
  const [leavingTo, setLeavingTo] = useState<LayoutRectangle | null>(null);
  const busy = savingKey !== null;
  const papers: NotePaper[] = isNew ? [{ key: "new", note: null }] : notePapers(notes);
  const isPaperChanged = ({ key, note }: NotePaper) => (drafts[key] ?? note ?? "").trim() !== (note ?? "");

  // iOS only keeps the line being written above the keyboard. This brings up the buttons under it too.
  useEffect(() => {
    const opened = Keyboard.addListener("keyboardDidShow", () => {
      const end = writingKey.current === null ? undefined : paperEnds.current[writingKey.current];
      if (end !== undefined && end + 12 > listHeight.current) scrollRef.current?.scrollTo({ y: end + 12 - listHeight.current });
    });
    return () => opened.remove();
  }, []);

  useEffect(() => {
    if (!leavingTo) return;
    const timer = setTimeout(onClose, LEAVE_MS);
    return () => clearTimeout(timer);
    // Only leaving starts this, not a new onClose from a parent that rendered again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leavingTo]);

  function leave(to: LayoutRectangle) {
    Keyboard.dismiss();
    // The papers' places are measured from the top of the list.
    setLeavingTo({ ...to, y: to.y + scrolled.current });
    onOut?.(false);
  }

  async function save({ key, note }: NotePaper, after: string | null) {
    setSavingKey(key);
    setFailure(null);
    try {
      const change: RecipeNoteChange = { before: note, after };
      const saved = (await patchJson(`/api/recipes/${encodeURIComponent(recipeId)}`, { note: change }, isRecipeDetail, token)).notes ?? [];
      onChange(saved);
      if (isNew) {
        // The stack moves, or first appears, when the note joins it.
        requestAnimationFrame(() => {
          if (stackRef?.current) stackRef.current.measureInWindow((x, y, width, height) => leave({ x, y, width, height }));
          else leave(from);
        });
        return;
      }
      if (saved.length === 0) { onClose(); return; }
      setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([other]) => other !== key)));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setFailure({ key, message: caught instanceof Error ? caught.message : "Unable to save your note. Try again." });
    }
    setSavingKey(null);
  }

  function close() {
    if (busy || leavingTo) return;
    if (!papers.some(isPaperChanged)) { leave(from); return; }
    Alert.alert("Discard your changes?", undefined, [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => leave(from) },
    ]);
  }

  function confirmDelete(paper: NotePaper) {
    Alert.alert("Delete this note?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void save(paper, null) },
    ]);
  }

  return <Modal visible animationType="none" transparent onRequestClose={close}>
    {leavingTo ? null : <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(LEAVE_MS)} style={styles.dim} />}
    <KeyboardAvoidingView accessibilityViewIsModal behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.papers, { paddingBottom: insets.bottom + 24, paddingTop: insets.top + 64 }]} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled"
        onLayout={({ nativeEvent }) => { listHeight.current = nativeEvent.layout.height; }} onScroll={({ nativeEvent }) => { scrolled.current = nativeEvent.contentOffset.y; }} scrollEventThrottle={16} style={styles.flex}>
        <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
        {papers.map((paper, index) => <FlyingPaper key={paper.key} index={index} from={from} leavingTo={leavingTo} onOut={index === 0 ? () => onOut?.(true) : undefined} onEnd={(end) => { paperEnds.current[paper.key] = end; }}>
          <View style={styles.tape} />
          <RuledInput autoFocus={isNew} editable={!busy} label={papers.length > 1 ? `Note ${index + 1}` : "Note"} lines={papers.length > 1 ? 3 : 5}
            onFocus={() => { writingKey.current = paper.key; }} onChangeText={(text) => setDrafts((current) => ({ ...current, [paper.key]: text }))} value={drafts[paper.key] ?? paper.note ?? ""} />
          {failure?.key === paper.key ? <Banner>{failure.message}</Banner> : null}
          <View style={styles.actions}>
            {index === 0 ? <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.hint}>Only you can see {papers.length > 1 ? "these" : "this"}.</Text> : null}
            {paper.note === null ? null : <SmallButton label="Delete" color={colors.accent} disabled={busy} onPress={() => confirmDelete(paper)} />}
            {isPaperChanged(paper) ? <SmallButton label={savingKey === paper.key ? "Saving..." : "Save"} color={colors.primary} disabled={busy} onPress={() => void save(paper, drafts[paper.key])} /> : null}
          </View>
        </FlyingPaper>)}
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Close notes" disabled={busy} hitSlop={6} onPress={close} style={({ pressed }) => [styles.close, { top: insets.top + 8 }, pressed && styles.pressed]}>
        <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} size={15} tintColor={colors.text} weight="semibold" />
      </Pressable>
    </KeyboardAvoidingView>
  </Modal>;
}

/** A paper that comes out of `from` to its own place in the list, and later goes back. iPhones set to reduce motion skip the flight. */
function FlyingPaper({ index, from, leavingTo, onOut, onEnd, children }: {
  index: number; from: LayoutRectangle; leavingTo: LayoutRectangle | null; onOut?: () => void; /** Where the paper ends in the list. */ onEnd: (end: number) => void; children: ReactNode;
}) {
  const [place, setPlace] = useState<LayoutRectangle | null>(null);
  const out = useSharedValue(0);
  const isPlaced = place !== null;
  const isLeaving = leavingTo !== null;
  useEffect(() => {
    if (isLeaving) out.set(withTiming(0, { duration: LEAVE_MS }));
    else if (isPlaced) {
      out.set(withDelay(index * 60, withSpring(1, { damping: 19, mass: 0.8, stiffness: 190 })));
      onOut?.();
    }
    // A paper that moves up when another is deleted stays out.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaced, isLeaving]);

  const end = leavingTo ?? from;
  const away = place ? {
    x: end.x + end.width / 2 - (place.x + place.width / 2),
    y: end.y + end.height / 2 - (place.y + place.height / 2),
    scale: Math.min(end.width / place.width, 1),
  } : { x: 0, y: 0, scale: 1 };
  const angle = PAPER_ANGLES[index % PAPER_ANGLES.length];
  const style = useAnimatedStyle(() => {
    const left = 1 - out.get();
    return {
      opacity: !isPlaced ? 0 : isLeaving ? Math.min(1, out.get() * 3) : 1,
      transform: [{ translateX: away.x * left }, { translateY: away.y * left }, { scale: 1 + (away.scale - 1) * left }, { rotate: angle }],
    };
  });
  return <Animated.View onLayout={({ nativeEvent: { layout } }) => { setPlace(layout); onEnd(layout.y + layout.height); }} style={[styles.paper, { zIndex: 9 - index }, style]}>{children}</Animated.View>;
}

function SmallButton({ label, color, disabled, onPress }: { label: string; color: string; disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} hitSlop={{ left: 8, right: 8 }} onPress={onPress} style={({ pressed }) => [styles.small, (pressed || disabled) && styles.pressed]}>
    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.smallText, { color }]}>{label}</Text>
  </Pressable>;
}

/** Writing on ruled lines, which follow the phone's text size. */
function RuledInput({ value, onChangeText, autoFocus, editable, onFocus, label, lines }: { onFocus: () => void; label: string; lines: number; value: string; onChangeText: (text: string) => void; autoFocus: boolean; editable: boolean }) {
  const line = LINE_HEIGHT * Math.min(useWindowDimensions().fontScale, MAX_FONT_SCALE);
  const [height, setHeight] = useState(0);
  return <View onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rules]}>
      {Array.from({ length: Math.floor(height / line) }, (_, index) => <View key={index} style={[styles.rule, { height: line }]} />)}
    </View>
    <TextInput accessibilityLabel={label} autoFocus={autoFocus} editable={editable} maxFontSizeMultiplier={MAX_FONT_SCALE} maxLength={maxRecipeNoteLength} multiline
      onChangeText={onChangeText} onFocus={onFocus} scrollEnabled={false}
      style={[styles.input, { minHeight: line * lines }]} value={value} />
  </View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  add: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 44 },
  addText: { color: colors.text, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  // The part below the heading's row is what the card covers.
  stack: { height: 82, marginBottom: -30, marginLeft: "auto", marginRight: 16, width: 158 },
  sheet: { ...StyleSheet.absoluteFill, backgroundColor: colors.note, borderRadius: 3, boxShadow: "0 2px 8px rgba(70, 50, 20, 0.22)", paddingHorizontal: 12, paddingTop: 7 },
  under: { backgroundColor: colors.noteUnder },
  stackText: { color: colors.pencil, fontFamily: handwritingFont, fontSize: 16, lineHeight: 20 },
  notesButton: { backgroundColor: colors.note, borderRadius: 3, boxShadow: "0 1px 5px rgba(70, 50, 20, 0.22)", justifyContent: "center", minHeight: 36, paddingHorizontal: 14, transform: [{ rotate: "1.5deg" }] },
  notesButtonText: { color: colors.pencil, fontFamily: handwritingFont, fontSize: 18 },
  out: { opacity: 0 },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0, 0, 0, 0.15)" },
  hint: { color: colors.noteMuted, flex: 1, fontFamily: sansFont, fontSize: 13 },
  close: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 20, boxShadow: "0 2px 8px rgba(40, 32, 16, 0.28)", height: 40, justifyContent: "center", position: "absolute", right: 16, width: 40 },
  papers: { flexGrow: 1, gap: 28, justifyContent: "center", paddingHorizontal: 24 },
  paper: { backgroundColor: colors.note, borderBottomRightRadius: 28, borderRadius: 4, boxShadow: "0 2px 4px rgba(50, 40, 20, 0.2), 0 14px 32px rgba(40, 32, 16, 0.38)", paddingHorizontal: 20, paddingTop: 20 },
  tape: { alignSelf: "center", backgroundColor: "rgba(255, 250, 240, 0.8)", boxShadow: "0 1px 2px rgba(70, 50, 20, 0.18)", height: 24, position: "absolute", top: -11, transform: [{ rotate: "2deg" }], width: 96 },
  actions: { alignItems: "center", flexDirection: "row", gap: 20, justifyContent: "flex-end", minHeight: 44 },
  small: { justifyContent: "center", minHeight: 44 },
  smallText: { fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  rules: { overflow: "hidden" },
  rule: { borderBottomColor: colors.noteLine, borderBottomWidth: 1 },
  input: { color: colors.pencil, fontFamily: handwritingFont, fontSize: 20, lineHeight: LINE_HEIGHT, padding: 0, paddingTop: 0, textAlignVertical: "top" },
});
