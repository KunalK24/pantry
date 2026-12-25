import { coverTone, recipeArt } from "@pantry/shared/food-art";
import { recipeImagePath, type RecipeImage } from "@pantry/shared/recipe";
import { useMemo, useState } from "react";
import { Image, StyleSheet, View, type DimensionValue } from "react-native";

import { FoodRow, Plank } from "@/components/Shelf";
import { getApiBaseUrl } from "@/config";

/** A recipe's photo, or its main ingredients on a shelf when it has none. */
export default function RecipeCover({ recipe, token, large = false, style }: {
  recipe: { id: string; name: string } & RecipeImage;
  token: string;
  large?: boolean;
  style?: { height: DimensionValue; width: DimensionValue; borderRadius?: number };
}) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [measured, setMeasured] = useState({ height: 0, width: 0 });
  const imagePath = recipe.imageUrl === `/api/recipes/${recipe.id}/image` ? recipeImagePath(recipe, large ? "full" : "thumb") : null;
  const imageKey = `${token}:${imagePath}`;
  const failed = failedKey === imageKey;

  const source = useMemo(() => imagePath ? {
    uri: `${getApiBaseUrl()}${imagePath}`,
    headers: { Authorization: `Bearer ${token}` },
    cache: "default" as const,
  } : null, [imagePath, token]);
  if (!imagePath || failed) {
    // Fixed sizes draw at once; others, such as a full-width cover, wait for their first layout.
    const height = typeof style?.height === "number" ? style.height : measured.height;
    const width = typeof style?.width === "number" ? style.width : measured.width;
    return (
      <View accessible accessibilityLabel={`No photo for ${recipe.name}`}
        onLayout={({ nativeEvent: { layout } }) => {
          if (layout.height !== measured.height || layout.width !== measured.width) setMeasured({ height: layout.height, width: layout.width });
        }}
        style={[styles.placeholder, large ? styles.large : styles.small, { backgroundColor: coverTone(recipe.id) }, style]}>
        {height && width ? <>
          <FoodRow foods={recipeArt(recipe.name)} height={height * 0.52} width={width * 0.84} />
          <Plank thickness={Math.min(12, Math.max(4, Math.round(height * 0.07)))} />
        </> : null}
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
  image: { backgroundColor: "#e7ebe4", borderRadius: 14 },
  placeholder: { alignItems: "center", borderRadius: 14, justifyContent: "flex-end", overflow: "hidden" },
  small: { width: 72, height: 72 },
  large: { width: "100%", height: 220 },
});
