import {
  groupReceiptRows, isReceiptScanResponse, MAX_RECEIPT_PHOTOS, receiptSavedText, receiptText, receiptTicks, type ReceiptRow, type ReceiptSaveResult,
} from "@pantry/shared/receipt";
import * as ImagePicker from "expo-image-picker";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiError, postJson } from "@/api/client";
import AiConsentSheet from "@/components/AiConsentSheet";
import ReceiptLineRow from "@/components/ReceiptLineRow";
import ReceiptPhotoSheet, { type ReceiptPhoto } from "@/components/ReceiptPhotoSheet";
import { Banner, FormButton, formStyles } from "@/components/ui/form";
import { SheetHeader } from "@/components/ui/sheet";
import { useReceiptReview, type ReceiptReview } from "@/hooks/useReceiptReview";
import { prepareReceiptPhoto } from "@/images/photo";
import { hasAiConsent, setAiConsent } from "@/privacy/ai-consent";
import { colors, type ShelfTone } from "@/theme/colors";
import { sansFont, serifFont } from "@/theme/typography";

const READ_TIMEOUT_MS = 100_000;

const sources: { source: "camera" | "library"; label: string; icon: SymbolViewProps["name"] }[] = [
  { source: "camera", label: "Take photo", icon: { ios: "camera", android: "photo_camera", web: "photo_camera" } },
  { source: "library", label: "Choose photo", icon: { ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" } },
];

function RowGroup({ title, hint, rows, review, tone }: { title: string; hint?: string; rows: ReceiptRow[]; review: ReceiptReview; tone: ShelfTone }) {
  if (!rows.length) return null;
  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.groupTitle}>{title} <Text style={styles.count}>({rows.length})</Text></Text>
    {hint ? <Text style={styles.groupHint}>{hint}</Text> : null}
    <View style={styles.card}>
      {rows.map((row, index) => <ReceiptLineRow key={row.id} isFirst={index === 0} review={review} row={row} tone={tone} />)}
    </View>
  </View>;
}

/** Photograph a receipt, check what it says, and add the food to the pantry. Mount it to open it. */
export default function ReceiptScanSheet({ userId, token, groceryListId, onClose, onSaved, onUnauthorized }: {
  userId: string;
  token: string;
  /** The list to tick off. Without one, the latest list is used. */
  groceryListId?: string;
  onClose: () => void;
  onSaved: (result: ReceiptSaveResult) => void;
  onUnauthorized: () => void;
}) {
  const insets = useSafeAreaInsets();
  const tone: ShelfTone = groceryListId ? "groceries" : "pantry";
  const scrollRef = useRef<ScrollViewInstance>(null);
  const busyRef = useRef(false);
  const [photos, setPhotos] = useState<ReceiptPhoto[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [askingConsent, setAskingConsent] = useState(false);
  const [saved, setSaved] = useState<ReceiptSaveResult | null>(null);
  const [isLeftOutOpen, setIsLeftOutOpen] = useState(false);
  const [isPhotoOpen, setIsPhotoOpen] = useState(false);
  const review = useReceiptReview({
    token, groceryListId, onUnauthorized,
    onSaved: (result) => { setPhotos([]); setSaved(result); onSaved(result); },
  });

  async function addPhotos(source: "camera" | "library") {
    if (busyRef.current) return;
    busyRef.current = true;
    setReadError(null);
    try {
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        setReadError("Allow camera access in Settings to photograph a receipt.");
        return;
      }
      const room = MAX_RECEIPT_PHOTOS - photos.length;
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: room > 1, orderedSelection: true, selectionLimit: room });
      if (result.canceled) return;
      setPhotos((current) => [...current, ...result.assets.map(({ uri, width, height }) => ({ uri, width, height }))].slice(0, MAX_RECEIPT_PHOTOS));
    } catch (caught) {
      setReadError(caught instanceof Error ? caught.message : "Unable to open that photo.");
    } finally {
      busyRef.current = false;
    }
  }

  async function read() {
    if (busyRef.current || !photos.length) return;
    if (!hasAiConsent(userId)) { setReadError(null); setAskingConsent(true); return; }
    busyRef.current = true;
    setIsReading(true);
    setReadError(null);
    try {
      // One at a time, since several full-size photos in memory can be too much for an older phone.
      const images: { mimeType: "image/jpeg"; data: string }[] = [];
      for (const photo of photos) images.push({ mimeType: "image/jpeg", data: (await prepareReceiptPhoto(photo, photos.length)).data });
      const { scan } = await postJson("/api/receipt-scans", { images }, isReceiptScanResponse, token, READ_TIMEOUT_MS);
      if (!scan.lines.length) { setReadError(receiptText.nothingRead); return; }
      review.start(scan);
      // With nothing to add, what was left out is the only thing to look at.
      setIsLeftOutOpen(scan.lines.every((line) => line.kind === "leftOut"));
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { onUnauthorized(); return; }
      setReadError(caught instanceof ApiError && (caught.status ?? 0) >= 500 ? "Unable to read this receipt. Please try again."
        : caught instanceof Error ? caught.message : "Unable to read this receipt. Please try again.");
    } finally {
      busyRef.current = false;
      setIsReading(false);
    }
  }

  function allowAndRead() {
    setAiConsent(userId, true);
    setAskingConsent(false);
    void read();
  }

  function requestClose() {
    if (review.isSaving) return;
    if (!review.isReviewing && !isReading && !photos.length) { onClose(); return; }
    Alert.alert(receiptText.discardTitle, receiptText.discardHint, [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: onClose },
    ]);
  }

  const groups = groupReceiptRows(review.rows);
  const selectedCount = review.rows.filter((row) => row.selected).length;
  const ticks = receiptTicks(review.rows, review.matches);
  const list = review.matches?.list;

  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={requestClose}>
    <View style={styles.screen}>
      <SheetHeader tone={tone} title={review.isReviewing && review.store ? `${review.store} receipt` : receiptText.title}
        left={{ label: saved ? "Done" : "Cancel", accessibilityLabel: "Close receipt scan", disabled: review.isSaving, onPress: requestClose }} />
      <ScrollView ref={scrollRef} automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {saved ? <Banner tone="info">{receiptSavedText(saved)}</Banner> : review.isReviewing ? <>
          <Text style={styles.intro}>{receiptText.reviewHint}</Text>
          {groups.check.length + groups.ready.length === 0 ? <Banner tone="info">{receiptText.noFood}</Banner> : null}
          <RowGroup review={review} rows={groups.check} title={receiptText.checkTitle} tone={tone} />
          <RowGroup review={review} rows={groups.ready} title={receiptText.readyTitle} tone={tone} />
          {groups.leftOut.length ? <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: isLeftOutOpen }} onPress={() => setIsLeftOutOpen((open) => !open)}
              style={({ pressed }) => [styles.leftOut, pressed && styles.pressed]}>
              <Text style={[styles.groupTitle, formStyles.grow]}>{receiptText.leftOutTitle} <Text style={styles.count}>({groups.leftOut.length})</Text></Text>
              <SymbolView name={isLeftOutOpen ? { ios: "chevron.up", android: "expand_less", web: "expand_less" } : { ios: "chevron.down", android: "expand_more", web: "expand_more" }}
                size={14} tintColor={colors.textMuted} weight="semibold" />
            </Pressable>
            {isLeftOutOpen ? <View style={styles.group}>
              <Text style={styles.groupHint}>{receiptText.leftOutHint}</Text>
              <View style={styles.card}>
                {groups.leftOut.map((row, index) => <ReceiptLineRow key={row.id} isFirst={index === 0} review={review} row={row} tone={tone} />)}
              </View>
            </View> : null}
          </> : null}
          {ticks.length && list ? <View style={[styles.card, styles.tickCard]}>
            <View style={formStyles.grow}>
              <Text style={styles.tickTitle}>{receiptText.tickOff(list.name)}</Text>
              <Text style={formStyles.hint}>{ticks.map(({ name }) => name).join(", ")}</Text>
            </View>
            <Switch accessibilityLabel={receiptText.tickOff(list.name)} disabled={review.isSaving} onValueChange={review.setIsTickingOff}
              trackColor={{ true: colors.primary }} value={review.isTickingOff} />
          </View> : null}
        </> : <>
          <Text style={styles.intro}>{receiptText.intro}</Text>
          {photos.length ? <View style={styles.photos}>
            {photos.map((photo, index) => <View key={`${photo.uri}:${index}`} style={styles.photoFrame}>
              <Image accessibilityLabel={`Receipt photo ${index + 1}`} source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${index + 1}`} disabled={isReading} hitSlop={6}
                onPress={() => { setReadError(null); setPhotos((current) => current.filter((_, position) => position !== index)); }}
                style={({ pressed }) => [styles.remove, (pressed || isReading) && styles.pressed]}>
                <SymbolView name={{ ios: "xmark", android: "close", web: "close" }} size={13} tintColor={colors.danger} weight="bold" />
              </Pressable>
            </View>)}
          </View> : null}
          {photos.length && photos.length < MAX_RECEIPT_PHOTOS ? <Text style={styles.addMore}>{receiptText.addPhoto}</Text> : null}
          {photos.length < MAX_RECEIPT_PHOTOS ? <View style={styles.sources}>
            {sources.map(({ source, label, icon }) => <Pressable key={source} accessibilityRole="button" accessibilityLabel={label} disabled={isReading}
              onPress={() => void addPhotos(source)} style={({ pressed }) => [styles.source, photos.length > 0 && styles.sourceSmall, (pressed || isReading) && styles.pressed]}>
              <View style={styles.sourceIcon}><SymbolView name={icon} size={22} tintColor={colors.warning} /></View>
              <Text style={styles.sourceText}>{label}</Text>
            </Pressable>)}
          </View> : null}
          <Text style={styles.groupHint}>{receiptText.disclosure}</Text>
          {isReading ? <View accessibilityLiveRegion="polite" style={styles.status}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[formStyles.hint, formStyles.grow]}>{receiptText.reading}</Text>
          </View> : null}
          {readError ? <Banner>{readError}</Banner> : null}
        </>}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {review.error ? <Banner>{review.error}</Banner> : null}
        {saved ? <FormButton label={receiptText.rescan} variant="secondary" onPress={() => setSaved(null)} />
          : review.isReviewing ? <View style={styles.reviewActions}>
            <FormButton label={receiptText.seePhotos(photos.length)} variant="secondary" onPress={() => setIsPhotoOpen(true)} />
            <View style={formStyles.grow}>
              <FormButton label={receiptText.addLabel(selectedCount)} busy={review.isSaving} disabled={!selectedCount} onPress={() => void review.save()} />
            </View>
          </View>
            : <FormButton label={receiptText.read} busy={isReading} disabled={!photos.length} onPress={() => void read()} />}
      </View>
      {isPhotoOpen ? <ReceiptPhotoSheet photos={photos} tone={tone} onClose={() => setIsPhotoOpen(false)} /> : null}
      {askingConsent ? <AiConsentSheet onAllow={allowAndRead} onClose={() => setAskingConsent(false)} /> : null}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  content: { gap: 14, padding: 16, paddingBottom: 24 },
  intro: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  group: { gap: 8 },
  groupTitle: { color: colors.text, fontFamily: serifFont, fontSize: 21, fontWeight: "700", letterSpacing: -0.3, paddingHorizontal: 4 },
  count: { color: colors.textMuted, fontFamily: sansFont, fontSize: 16, fontWeight: "600" },
  groupHint: { color: colors.textMuted, fontFamily: sansFont, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  leftOut: { alignItems: "center", flexDirection: "row", minHeight: 44, paddingRight: 8 },
  tickCard: { alignItems: "center", flexDirection: "row", gap: 12, padding: 16 },
  tickTitle: { color: colors.text, fontFamily: sansFont, fontSize: 16, fontWeight: "600", marginBottom: 2 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photoFrame: { borderColor: colors.border, borderRadius: 18, borderWidth: 1, overflow: "hidden" },
  photo: { backgroundColor: colors.surfaceMuted, height: 160, width: 104 },
  remove: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 16, height: 32, justifyContent: "center", position: "absolute", right: 6, top: 6, width: 32 },
  addMore: { color: colors.text, fontFamily: sansFont, fontSize: 15, fontWeight: "600", paddingHorizontal: 4 },
  sources: { flexDirection: "row", gap: 12 },
  source: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 24, borderWidth: 1, flex: 1, gap: 10, paddingVertical: 22 },
  sourceSmall: { paddingVertical: 12 },
  sourceIcon: { alignItems: "center", backgroundColor: colors.mustardSoft, borderRadius: 24, height: 48, justifyContent: "center", width: 48 },
  sourceText: { color: colors.text, fontFamily: sansFont, fontSize: 15, fontWeight: "600" },
  status: { alignItems: "center", flexDirection: "row", gap: 10, paddingHorizontal: 4 },
  footer: { backgroundColor: colors.background, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  reviewActions: { flexDirection: "row", gap: 10 },
  pressed: { opacity: 0.6 },
});
