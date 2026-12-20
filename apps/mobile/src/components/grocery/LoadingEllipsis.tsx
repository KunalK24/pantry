import { useEffect, useState } from "react";
import { Animated } from "react-native";

import { styles } from "@/components/grocery/styles";

export default function LoadingEllipsis({ light = false }: { light?: boolean }) {
  const [opacity] = useState(() => new Animated.Value(0.35));
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.35, duration: 350, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.Text accessibilityLabel="Saving" style={[styles.loadingEllipsis, light && styles.loadingEllipsisLight, { opacity }]}>•••</Animated.Text>;
}
