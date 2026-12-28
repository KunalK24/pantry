import { isAccountResponse } from "@pantry/shared/account";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";

import { ApiError, deleteJson, postJson } from "@/api/client";
import { useAuth } from "@/auth/session";
import { prepareProfilePhoto } from "@/images/photo";

/** Chooses, saves and removes the signed-in person's photo. Each change is saved straight away. */
export function useProfilePhoto(token: string) {
  const { clearSession, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  async function run(change: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await change();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(caught instanceof Error && !(caught instanceof ApiError && caught.status === 500)
        ? caught.message : "Your photo couldn’t be saved. Try again in a moment.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const choosePhoto = (source: "library" | "camera") => run(async () => {
    if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      throw new Error("Allow camera access in Settings to take a photo.");
    }
    const options: ImagePicker.ImagePickerOptions = { allowsEditing: true, aspect: [1, 1], mediaTypes: ["images"], quality: 1 };
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front })
      : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const photo = await prepareProfilePhoto(asset.uri, asset.width, asset.height);
    updateUser((await postJson("/api/account/photo", photo, isAccountResponse, token)).user);
  });

  const removePhoto = () => run(async () => {
    updateUser((await deleteJson("/api/account/photo", isAccountResponse, token)).user);
  });

  return { busy, error, choosePhoto, removePhoto };
}
