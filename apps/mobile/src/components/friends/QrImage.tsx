import { toQrCode } from "@pantry/shared/qr";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { toQR } from "toqr";

import { colors } from "@/theme/colors";

const QUIET_SQUARES = 4;

/** A QR code no wider than `maxWidth`. Its squares are whole points, so no gaps show between them. */
export default memo(function QrImage({ text, maxWidth, label }: { text: string; maxWidth: number; label: string }) {
  const { size, runs } = toQrCode(toQR(text));
  const square = Math.max(1, Math.floor(maxWidth / (size + QUIET_SQUARES * 2)));
  const side = square * (size + QUIET_SQUARES * 2);
  return <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.paper, { height: side, width: side }]}>
    {runs.map(({ x, y, length }) => <View key={`${x}-${y}`} style={[styles.run, {
      height: square, left: (x + QUIET_SQUARES) * square, top: (y + QUIET_SQUARES) * square, width: length * square,
    }]} />)}
  </View>;
});

const styles = StyleSheet.create({
  paper: { backgroundColor: "#ffffff", borderRadius: 16 },
  run: { backgroundColor: colors.text, position: "absolute" },
});
