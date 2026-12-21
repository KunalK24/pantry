import { recipeImagePath, type RecipeImage } from "@pantry/shared/recipe";
import { useMemo, useState } from "react";
import { Image, StyleSheet, Text, View, type DimensionValue } from "react-native";

import { getApiBaseUrl } from "@/config";
import { serifFont } from "@/theme/typography";

const placeholderTones = [
  { from: "#f3e1d6", to: "#d6e7db", text: "#9b5f4c" },
  { from: "#e6efe5", to: "#f7eadc", text: "#35644f" },
  { from: "#efe8d8", to: "#dde8ef", text: "#6c7558" },
  { from: "#f5e6df", to: "#e4eadf", text: "#b66f54" },
] as const;

export default function RecipeCover({ recipe, token, large = false, style }: {
  recipe: { id: string; name: string } & RecipeImage;
  token: string;
  large?: boolean;
  style?: { height: DimensionValue; width: DimensionValue; borderRadius?: number };
}) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const imagePath = recipe.imageUrl === `/api/recipes/${recipe.id}/image` ? recipeImagePath(recipe, large ? "full" : "thumb") : null;
  const imageKey = `${token}:${imagePath}`;
  const failed = failedKey === imageKey;
  const toneIndex = [...recipe.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % placeholderTones.length;
  const tone = placeholderTones[toneIndex];
  const side = typeof style?.height === "number" ? style.height : large ? null : 72;
  // Initials scale with the cover so small thumbnails stay balanced.
  const initialsSize = side === null ? null : Math.round(Math.min(28, Math.max(13, side * 0.38)));
  const initials = recipe.name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("") || "R";

  const source = useMemo(() => imagePath ? {
    uri: `${getApiBaseUrl()}${imagePath}`,
    headers: { Authorization: `Bearer ${token}` },
    cache: "default" as const,
  } : null, [imagePath, token]);
  if (!imagePath || failed) {
    return (
      <View accessibilityLabel={`No photo for ${recipe.name}`} style={[styles.placeholder, large ? styles.large : styles.small,
        { backgroundColor: tone.from, backgroundImage: `linear-gradient(135deg, ${tone.from}, ${tone.to})` }, style]}>
        <Text style={[styles.placeholderText, large && styles.largeInitials,
          initialsSize !== null && { fontSize: initialsSize, lineHeight: Math.round(initialsSize * 1.15) }, { color: tone.text }]}>{initials}</Text>
      </View>
    );
  }

  return (
    <Image
      accessibilityLabel={`${recipe.name} photo`}
      onError={() => setFailedKey(imageKey)}
      source={source ?? undefined}
      style={[styles.image, large ? styles.large : styles.small, style]}
    />
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: "#e7ebe4", borderRadius: 10 },
  placeholder: { alignItems: "center", borderRadius: 10, justifyContent: "center", overflow: "hidden" },
  placeholderText: { fontFamily: serifFont, fontSize: 28, fontWeight: "700", includeFontPadding: false, textAlign: "center" },
  largeInitials: { fontSize: 48 },
  small: { width: 72, height: 72 },
  large: { width: "100%", height: 220 },
});
