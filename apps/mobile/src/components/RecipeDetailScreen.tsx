import { Link, router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ApiError, deleteJson, deleteNoContent, getJson, patchJson, postFormJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import RecipeCover from "@/components/RecipeCover";
import { prepareImportPhoto, type PreparedPhoto } from "@/images/photo";
import { formatMealType, isRecipeDetail, isSafeRecipeId, type RecipeDetail } from "@/recipes/recipe";

const COVER_UPLOAD_TIMEOUT_MS = 60_000;
type ImageResponse = { imageUrl: string };
const isImageResponse = (value: unknown): value is ImageResponse =>
  typeof value === "object" && value !== null && "imageUrl" in value && typeof value.imageUrl === "string";

export default function RecipeDetailScreen({ id, session }: { id: string; session: Session }) {
  const { clearSession } = useAuth();
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [favoritePending, setFavoritePending] = useState(false);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const favoritePendingRef = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const [selectedCover, setSelectedCover] = useState<PreparedPhoto | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverStatus, setCoverStatus] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverNotice, setCoverNotice] = useState<string | null>(null);
  const [coverVersion, setCoverVersion] = useState(0);
  const [showActions, setShowActions] = useState(false);
  const coverPendingRef = useRef(false);
  const invalidId = !isSafeRecipeId(id);

  useEffect(() => {
    if (invalidId) return;

    let active = true;
    getJson(`/api/recipes/${encodeURIComponent(id)}`, isRecipeDetail, session.token).then(
      (result) => {
        if (!active) return;
        setRecipe(result);
        setError(null);
        setMissing(false);
        setLoading(false);
      },
      (caught: unknown) => {
        if (!active) return;
        setRecipe(null);
        if (caught instanceof ApiError && caught.status === 401) {
          clearSession();
          return;
        }
        const notFound = caught instanceof ApiError && caught.status === 404;
        setError(notFound ? "Recipe not found." : caught instanceof Error ? caught.message : "Unable to load this recipe.");
        setMissing(notFound);
        setLoading(false);
      },
    );
    return () => { active = false; };
  }, [clearSession, id, invalidId, retryCount, session.token]);

  function retry() {
    setRecipe(null);
    setError(null);
    setLoading(true);
    setRetryCount((current) => current + 1);
  }

  async function toggleFavorite() {
    if (!recipe || favoritePendingRef.current || deletingRef.current || coverPendingRef.current) return;
    favoritePendingRef.current = true;
    setFavoritePending(true);
    setFavoriteError(null);
    try {
      const updated = await patchJson(
        `/api/recipes/${encodeURIComponent(recipe.id)}`,
        { isFavorite: !recipe.isFavorite },
        isRecipeDetail,
        session.token,
      );
      setRecipe(updated);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        setRecipe(null);
        setMissing(true);
        setError("Recipe not found.");
      } else {
        setFavoriteError(caught instanceof Error ? caught.message : "Unable to update favorite.");
      }
    } finally {
      favoritePendingRef.current = false;
      setFavoritePending(false);
    }
  }

  async function deleteCurrentRecipe(recipeToDelete: RecipeDetail) {
    if (deletingRef.current || favoritePendingRef.current || coverPendingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteJson(`/api/recipes/${encodeURIComponent(recipeToDelete.id)}`, isRecipeDetail, session.token);
      router.dismissTo("/recipes");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearSession();
      } else if (caught instanceof ApiError && caught.status === 404) {
        router.dismissTo("/recipes");
      } else {
        setDeleteError(caught instanceof Error ? caught.message : "Unable to delete this recipe.");
      }
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  function confirmDelete() {
    if (!recipe || deletingRef.current || favoritePendingRef.current || coverPendingRef.current) return;
    const recipeToDelete = recipe;
    Alert.alert("Delete recipe?", `Delete ${recipe.name}? This also removes it from meal plans and grocery list recipe selections.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => { void deleteCurrentRecipe(recipeToDelete); } },
    ]);
  }

  async function chooseCover(source: "library" | "camera") {
    if (!recipe || coverPendingRef.current || deletingRef.current || favoritePendingRef.current) return;
    coverPendingRef.current = true;
    setCoverBusy(true);
    setCoverStatus("Preparing photo…");
    setCoverError(null);
    setCoverNotice(null);
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) { setCoverError("Allow camera access in Settings to take a cover photo."); return; }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error("No photo was selected. Try again.");
      setSelectedCover(await prepareImportPhoto(asset.uri, asset.width, asset.height));
    } catch (caught) {
      setCoverError(caught instanceof Error ? caught.message : "Unable to prepare this photo.");
    } finally {
      coverPendingRef.current = false;
      setCoverBusy(false);
      setCoverStatus(null);
    }
  }

  async function uploadCover() {
    if (!recipe || !selectedCover || coverPendingRef.current || deletingRef.current || favoritePendingRef.current) return;
    coverPendingRef.current = true;
    setCoverBusy(true);
    setCoverStatus("Uploading cover photo…");
    setCoverError(null);
    setCoverNotice(null);
    const path = `/api/recipes/${encodeURIComponent(recipe.id)}/image` as const;
    try {
      const form = new FormData();
      // React Native FormData accepts a local URI file part; DOM's Blob type omits this native shape.
      form.append("file", { uri: selectedCover.uri, name: "cover.jpg", type: "image/jpeg" } as unknown as Blob);
      const result = await postFormJson(path, form, isImageResponse, session.token, COVER_UPLOAD_TIMEOUT_MS);
      if (result.imageUrl !== `/api/recipes/${recipe.id}/image`) {
        throw new ApiError("invalid-response", "Pantry returned an unexpected image path.");
      }
      setRecipe((current) => current?.id === recipe.id ? { ...current, imageUrl: result.imageUrl } : current);
      setCoverVersion((current) => current + 1);
      setSelectedCover(null);
      setCoverNotice("Cover photo saved.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      if (caught instanceof ApiError && caught.status === 404) {
        setRecipe(null);
        setMissing(true);
        setError("Recipe not found.");
        return;
      }
      setCoverError(caught instanceof Error ? caught.message : "Unable to upload the cover photo.");
    } finally {
      coverPendingRef.current = false;
      setCoverBusy(false);
      setCoverStatus(null);
    }
  }

  async function removeCover() {
    if (!recipe?.imageUrl || coverPendingRef.current || deletingRef.current || favoritePendingRef.current) return;
    coverPendingRef.current = true;
    setCoverBusy(true);
    setCoverStatus("Removing cover photo…");
    setCoverError(null);
    setCoverNotice(null);
    try {
      await deleteNoContent(`/api/recipes/${encodeURIComponent(recipe.id)}/image`, session.token);
      setRecipe((current) => current?.id === recipe.id ? { ...current, imageUrl: null } : current);
      setCoverVersion((current) => current + 1);
      setCoverNotice("Cover photo removed.");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      if (caught instanceof ApiError && caught.status === 404) {
        setRecipe(null);
        setMissing(true);
        setError("Recipe not found.");
        return;
      }
      setCoverError(caught instanceof Error ? caught.message : "Unable to remove the cover photo.");
    } finally {
      coverPendingRef.current = false;
      setCoverBusy(false);
      setCoverStatus(null);
    }
  }

  function confirmRemoveCover() {
    if (!recipe?.imageUrl || coverPendingRef.current) return;
    Alert.alert("Remove cover photo?", `Remove the cover photo from ${recipe.name}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { void removeCover(); } },
    ]);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/recipes" asChild>
          <Pressable accessibilityRole="button" style={styles.back}><Text style={styles.backText}>← Recipes</Text></Pressable>
        </Link>
        {!invalidId && loading ? <ActivityIndicator accessibilityLabel="Loading recipe" color="#35644f" style={styles.loader} /> : null}
        {(invalidId || error) ? (
          <View style={styles.message}>
            <Text accessibilityRole="alert" style={styles.error}>{invalidId ? "Recipe not found." : error}</Text>
            {!invalidId && !missing ? (
              <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {!invalidId && recipe ? (
          <View style={styles.body}>
            <Text style={styles.title}>{recipe.name}</Text>
            <Text style={styles.meta}>{[
              formatMealType(recipe.mealType),
              recipe.timeMinutes ? `${recipe.timeMinutes} min` : null,
              recipe.isFavorite ? "Favorite" : null,
            ].filter(Boolean).join(" · ")}</Text>
            <RecipeCover recipe={recipe} token={session.token} large refreshKey={coverVersion} />
            {recipe.description ? <Text style={styles.description}>{recipe.description}</Text> : null}
            <Text style={styles.heading}>Ingredients</Text>
            {recipe.ingredients.map((ingredient, index) => (
              <Text key={`${index}-${ingredient.name}`} style={styles.line}>
                • {[ingredient.quantity, ingredient.unit, ingredient.name].filter(Boolean).join(" ")}
              </Text>
            ))}
            <Text style={styles.heading}>Instructions</Text>
            {recipe.instructions.map((step, index) => (
              <Text key={index} style={styles.line}>{index + 1}. {step}</Text>
            ))}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showActions }} onPress={() => setShowActions((current) => !current)} style={styles.editButton}>
              <Text style={styles.editText}>{showActions ? "Hide recipe actions" : "Recipe actions"}</Text>
            </Pressable>
            {showActions ? <View style={styles.coverControls}>
              {!deleting ? <Link href={{ pathname: "/recipes/edit/[id]", params: { id: recipe.id } }} asChild>
                <Pressable accessibilityRole="button" disabled={coverBusy} style={styles.editButton}><Text style={styles.editText}>Edit recipe</Text></Pressable>
              </Link> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={recipe.isFavorite ? "Remove from favorites" : "Add to favorites"}
                accessibilityState={{ selected: recipe.isFavorite, disabled: favoritePending || deleting || coverBusy }} disabled={favoritePending || deleting || coverBusy}
                onPress={() => void toggleFavorite()} style={styles.favoriteButton}>
                <Text style={styles.favoriteText}>{favoritePending ? "Saving…" : recipe.isFavorite ? "♥ Favorite" : "♡ Add to favorites"}</Text>
              </Pressable>
              {favoriteError ? <Text accessibilityRole="alert" style={styles.error}>{favoriteError}</Text> : null}
              <Text style={styles.coverHeading}>Cover photo</Text>
              <View style={styles.coverActions}>
                <Pressable accessibilityRole="button" disabled={coverBusy || deleting || favoritePending}
                  onPress={() => void chooseCover("library")} style={styles.editButton}>
                  <Text style={styles.editText}>Choose photo</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={coverBusy || deleting || favoritePending}
                  onPress={() => void chooseCover("camera")} style={styles.editButton}>
                  <Text style={styles.editText}>Take photo</Text>
                </Pressable>
                {recipe.imageUrl ? <Pressable accessibilityRole="button" disabled={coverBusy || deleting || favoritePending}
                  onPress={confirmRemoveCover} style={styles.editButton}>
                  <Text style={styles.deleteText}>Remove cover</Text>
                </Pressable> : null}
              </View>
              {selectedCover ? <View style={styles.coverPreview}>
                <Image accessibilityLabel="Selected cover photo" source={{ uri: selectedCover.uri }} style={styles.previewImage} />
                <Text style={styles.meta}>Selected photo ({(selectedCover.bytes / (1024 * 1024)).toFixed(1)} MiB). Save it to update this recipe.</Text>
                <View style={styles.coverActions}>
                  <Pressable accessibilityRole="button" disabled={coverBusy || deleting || favoritePending}
                    onPress={() => void uploadCover()} style={styles.saveCoverButton}>
                    <Text style={styles.saveCoverText}>Save cover photo</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={coverBusy} onPress={() => setSelectedCover(null)} style={styles.editButton}>
                    <Text style={styles.editText}>Discard selection</Text>
                  </Pressable>
                </View>
              </View> : null}
              {coverStatus ? <Text style={styles.meta}>{coverStatus}</Text> : null}
              {coverError ? <Text accessibilityRole="alert" style={styles.error}>{coverError}</Text> : null}
              {coverNotice ? <Text accessibilityRole="alert" style={styles.meta}>{coverNotice}</Text> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Delete recipe" disabled={deleting || favoritePending || coverBusy}
                onPress={confirmDelete} style={styles.deleteButton}>
                <Text style={styles.deleteText}>{deleting ? "Deleting…" : "Delete recipe"}</Text>
              </Pressable>
              {deleteError ? <Text accessibilityRole="alert" style={styles.error}>{deleteError}</Text> : null}
            </View> : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f7f6f1" },
  content: { flexGrow: 1, gap: 14, padding: 24 },
  back: { alignSelf: "flex-start", paddingVertical: 6 },
  backText: { color: "#35644f", fontSize: 16, fontWeight: "600" },
  loader: { marginTop: 24 },
  message: { alignItems: "flex-start", gap: 12 },
  error: { color: "#a12f2f", fontSize: 16, lineHeight: 22 },
  retry: { borderColor: "#35644f", borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  retryText: { color: "#35644f", fontSize: 15, fontWeight: "600" },
  body: { gap: 12 },
  coverControls: { backgroundColor: "#ffffff", borderColor: "#d8e4d9", borderRadius: 12, borderWidth: 1, gap: 10, padding: 14 },
  coverHeading: { color: "#244c38", fontSize: 18, fontWeight: "700" },
  coverActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  coverPreview: { gap: 8 },
  previewImage: { borderRadius: 9, height: 180, width: 180 },
  saveCoverButton: { backgroundColor: "#35644f", borderRadius: 10, minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10 },
  saveCoverText: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  title: { color: "#244c38", fontSize: 30, fontWeight: "700" },
  editButton: { alignSelf: "flex-start", borderColor: "#35644f", borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  editText: { color: "#35644f", fontSize: 16, fontWeight: "600" },
  favoriteButton: { alignSelf: "flex-start", borderColor: "#c5745a", borderRadius: 10, borderWidth: 1, minHeight: 44, paddingHorizontal: 14, justifyContent: "center" },
  favoriteText: { color: "#a8513a", fontSize: 16, fontWeight: "600" },
  deleteButton: { alignSelf: "flex-start", borderColor: "#a12f2f", borderRadius: 10, borderWidth: 1, minHeight: 44, paddingHorizontal: 14, justifyContent: "center" },
  deleteText: { color: "#a12f2f", fontSize: 16, fontWeight: "600" },
  meta: { color: "#526354", fontSize: 15 },
  description: { color: "#465a4d", fontSize: 16, lineHeight: 24 },
  heading: { color: "#244c38", fontSize: 21, fontWeight: "700", marginTop: 10 },
  line: { color: "#263d2d", fontSize: 16, lineHeight: 24 },
});
