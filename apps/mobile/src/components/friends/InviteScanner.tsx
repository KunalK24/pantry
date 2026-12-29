import { readInviteToken } from "@pantry/shared/friends";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { FormButton } from "@/components/ui/form";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

const QR_ONLY = { barcodeTypes: ["qr" as const] };

/** The camera, looking for a friend's code. It asks for the camera only when tapped, because a link can be pasted instead. */
export default function InviteScanner({ onFound }: { onFound: (token: string) => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [problem, setProblem] = useState<string | null>(null);
  // The camera reports the same code many times a second.
  const found = useRef(false);

  if (!permission?.granted) {
    const isDenied = permission !== null && !permission.canAskAgain;
    return <View style={[styles.window, styles.ask]}>
      <Text style={styles.askText}>{isDenied ? "Camera access is off for Pantry. Turn it on in Settings to scan a code." : "Point your camera at the code on your friend’s screen."}</Text>
      {permission ? <FormButton label={isDenied ? "Open Settings" : "Scan a code"} variant="secondary"
        onPress={() => void (isDenied ? Linking.openSettings() : requestPermission())} /> : null}
    </View>;
  }
  return <View style={styles.window}>
    <CameraView accessibilityLabel="Camera, looking for a code" barcodeScannerSettings={QR_ONLY} style={StyleSheet.absoluteFill}
      onMountError={() => setProblem("The camera couldn’t start. Paste a link instead.")}
      onBarcodeScanned={({ data }) => {
        if (found.current) return;
        const token = readInviteToken(data);
        if (!token) { setProblem("That isn’t a Pantry invite code."); return; }
        found.current = true;
        onFound(token);
      }} />
    <View pointerEvents="none" style={styles.frame} />
    <Text accessibilityLiveRegion="polite" style={styles.caption}>{problem ?? "Point at your friend’s code"}</Text>
  </View>;
}

const styles = StyleSheet.create({
  window: { alignItems: "center", backgroundColor: "#26332c", borderRadius: 24, height: 280, justifyContent: "center", overflow: "hidden" },
  ask: { gap: 16, padding: 24 },
  askText: { color: colors.onPrimary, fontFamily: sansFont, fontSize: 16, lineHeight: 23, textAlign: "center" },
  frame: { borderColor: colors.mustard, borderRadius: 24, borderWidth: 4, height: 176, marginBottom: 28, width: 176 },
  caption: {
    backgroundColor: "#26332ccc", borderRadius: 14, bottom: 14, color: colors.onPrimary, fontFamily: sansFont, fontSize: 14, fontWeight: "600",
    overflow: "hidden", paddingHorizontal: 12, paddingVertical: 6, position: "absolute",
  },
});
