import { receiptText } from "@pantry/shared/receipt";
import { useState } from "react";
import { Image, Modal, ScrollView, StyleSheet, View } from "react-native";

import { SheetHeader } from "@/components/ui/sheet";
import { colors, type ShelfTone } from "@/theme/colors";

export type ReceiptPhoto = { uri: string; width: number; height: number };

/** The receipt photos again, to pinch and read while its lines are checked. They come from this phone. */
export default function ReceiptPhotoSheet({ photos, tone, onClose }: { photos: ReceiptPhoto[]; tone: ShelfTone; onClose: () => void }) {
  const [turns, setTurns] = useState(0);
  const [width, setWidth] = useState(0);
  const isSideways = turns % 2 === 1;
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <View style={styles.screen}>
      <SheetHeader tone={tone} foods={[]} title={receiptText.photoTitle(photos.length)} subtitle="Pinch to zoom."
        left={{ label: "Done", accessibilityLabel: "Close photo", onPress: onClose }}
        right={{ label: "Rotate", accessibilityLabel: "Rotate photo", onPress: () => setTurns((current) => (current + 1) % 4) }} />
      {/* Turning the photo starts again at the normal size. */}
      <ScrollView key={turns} maximumZoomScale={5} minimumZoomScale={1} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={styles.scroll}>
        {width ? photos.map((photo, index) => {
          const shape = photo.width / photo.height || 3 / 4;
          const height = isSideways ? width * shape : width / shape;
          const size = isSideways ? { width: height, height: width } : { width, height };
          return <View key={`${photo.uri}:${index}`} style={[styles.frame, { height, width }]}>
            <Image accessibilityLabel={`Receipt photo ${index + 1}`} resizeMode="contain" source={{ uri: photo.uri }}
              style={[size, { transform: [{ rotate: `${turns * 90}deg` }] }]} />
          </View>;
        }) : null}
      </ScrollView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  scroll: { flex: 1 },
  frame: { alignItems: "center", justifyContent: "center", marginBottom: 8, overflow: "hidden" },
});
