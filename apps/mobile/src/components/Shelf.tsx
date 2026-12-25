import type { FoodArtName } from "@pantry/shared/food-art";
import type { ReactNode } from "react";
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";

import { colors } from "@/theme/colors";
import { foodImages } from "@/theme/food-images";
import { sansFont, serifFont } from "@/theme/typography";

/** One food drawing that fits inside a small box, such as beside a row's name. */
export function FoodIcon({ food, size = 32 }: { food: FoodArtName; size?: number }) {
  return <Image accessible={false} resizeMode="contain" source={foodImages[food].source} style={{ height: size, width: size }} />;
}

/**
 * Food standing side by side, at true relative sizes, no taller than `height` and no wider than `width`.
 * Put it directly above a Plank. With `settle`, each food drops into place unless Reduce Motion is on.
 */
export function FoodRow({ foods, height, width, settle = false, style }: {
  foods: readonly FoodArtName[]; height: number; width?: number; settle?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const gap = Math.max(2, Math.round(height * 0.1));
  const tallest = Math.max(1, ...foods.map((food) => foodImages[food].height));
  const naturalWidth = foods.reduce((sum, food) => sum + foodImages[food].height * foodImages[food].ratio, 0);
  const widthScale = width === undefined ? Infinity : Math.max(0, width - gap * (foods.length - 1)) / Math.max(1, naturalWidth);
  const scale = Math.min(height / tallest, widthScale);

  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[styles.row, { gap }, style]}>
    {foods.map((food, index) => {
      const { height: foodHeight, ratio, source } = foodImages[food];
      const size = { height: foodHeight * scale, width: foodHeight * ratio * scale };
      return settle
        ? <Animated.View key={food} entering={FadeInUp.delay(80 + index * 70).springify()}><Image accessible={false} source={source} style={size} /></Animated.View>
        : <Image key={food} accessible={false} source={source} style={size} />;
    })}
  </View>;
}

/** The wooden shelf under a row of food. */
export function Plank({ thickness = 10 }: { thickness?: number }) {
  return <View style={[styles.plank, { borderBottomWidth: Math.max(1, Math.round(thickness * 0.3)), height: thickness }]} />;
}

/** An empty list or section: food waiting on a shelf, with what to do next underneath. */
export function EmptyShelf({ foods, title, body, children }: { foods: readonly FoodArtName[]; title: string; body: string; children?: ReactNode }) {
  return <View style={styles.empty}>
    <View style={styles.emptyWall}><FoodRow foods={foods} height={76} width={240} /></View>
    <Plank thickness={8} />
    <View style={styles.emptyCopy}>
      <Text accessibilityRole="header" style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      {children}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "flex-end", flexDirection: "row" },
  plank: { alignSelf: "stretch", backgroundColor: colors.plank, borderBottomColor: colors.plankEdge },
  empty: { backgroundColor: colors.surface, borderRadius: 24, overflow: "hidden" },
  emptyWall: { alignItems: "center", backgroundColor: colors.mustardSoft, paddingTop: 22 },
  emptyCopy: { gap: 6, padding: 20 },
  emptyTitle: { color: colors.text, fontFamily: serifFont, fontSize: 22, fontWeight: "700", letterSpacing: -0.4 },
  emptyBody: { color: colors.textMuted, fontFamily: sansFont, fontSize: 15, lineHeight: 21 },
});
