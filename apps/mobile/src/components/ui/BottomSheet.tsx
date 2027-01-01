import { useEffect, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";

import { sheetStyles } from "@/components/ui/sheet";

const MOTION_MS = 200;

type CloseSheet = (action?: () => void) => void;

/**
 * A card that slides up while the page behind it dims in place. Mount it to open it. Its children get a `close`
 * that slides it away, then passes the action to `onClosed`.
 */
export default function BottomSheet({ closeLabel, avoidKeyboard = false, isOverlay = false, onClosed, children }: {
  closeLabel: string;
  /** Moves the card up while the keyboard is open. */
  avoidKeyboard?: boolean;
  /** Draws over screens shown as modals, such as Account. Only for a sheet held by the root layout. */
  isOverlay?: boolean;
  onClosed: (action?: () => void) => void;
  children: (close: CloseSheet) => ReactNode;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const closing = useSharedValue(false);
  const shown = useSharedValue(0);
  const backdropStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.get()) * height * 0.6 }] }));

  const close: CloseSheet = (action) => {
    if (closing.get()) return;
    closing.set(true);
    shown.set(withTiming(0, { duration: MOTION_MS }));
    setTimeout(() => onClosed(action), MOTION_MS);
  };

  useEffect(() => { shown.set(withTiming(1, { duration: MOTION_MS + 60 })); }, [shown]);
  useEffect(() => {
    // A Modal reports the back button itself.
    if (!isOverlay) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => { close(); return true; });
    return () => back.remove();
  });

  const content = <KeyboardAvoidingView accessibilityViewIsModal behavior="padding" enabled={avoidKeyboard} onAccessibilityEscape={() => close()} style={styles.container}>
    <Animated.View style={[StyleSheet.absoluteFill, sheetStyles.backdrop, backdropStyle]}>
      <Pressable accessibilityLabel={closeLabel} accessibilityRole="button" onPress={() => close()} style={StyleSheet.absoluteFill} />
    </Animated.View>
    <Animated.View style={[sheetStyles.bottomSheet, avoidKeyboard && { flexShrink: 1, marginTop: insets.top }, sheetStyle]}>{children(close)}</Animated.View>
  </KeyboardAvoidingView>;

  if (!isOverlay) return <Modal visible transparent animationType="none" onRequestClose={() => close()}>{content}</Modal>;
  // On iOS a plain view would sit behind screens shown as modals.
  return Platform.OS === "ios" ? <FullWindowOverlay>{content}</FullWindowOverlay> : <View style={StyleSheet.absoluteFill}>{content}</View>;
}

const styles = StyleSheet.create({ container: { flex: 1, justifyContent: "flex-end" } });
