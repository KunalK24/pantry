import { accountNameError, cleanAccountName, isAccountResponse } from "@pantry/shared/account";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { ApiError, patchJson } from "@/api/client";
import { useAuth } from "@/auth/session";
import { showActionMenu } from "@/components/actionMenu";
import { accountErrorMessage, AccountButton, AccountField, AccountFields, AccountForm, AccountLink, AccountMessage } from "@/components/AccountForm";
import ProfileShelf from "@/components/ProfileShelf";
import SignedOutRedirect from "@/components/SignedOutRedirect";
import { FormButton } from "@/components/ui/form";
import { useProfilePhoto } from "@/hooks/useProfilePhoto";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/account");
}

/** Changes the name and photo. Opened with `finish=1` to ask an older account for them. */
export default function EditProfileScreen() {
  const { finish } = useLocalSearchParams<{ finish?: string }>();
  const { session, clearSession, updateUser } = useAuth();
  const photo = useProfilePhoto(session?.token ?? "");
  const [name, setName] = useState(session?.user.name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <SignedOutRedirect />;
  const { user, token } = session;

  async function save() {
    if (saving) return;
    const nameError = accountNameError(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    const cleaned = cleanAccountName(name);
    if (cleaned === user.name) {
      close();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      updateUser((await patchJson("/api/account/profile", { name: cleaned }, isAccountResponse, token)).user);
      close();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) clearSession();
      else setError(accountErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  function openPhotoMenu() {
    showActionMenu({ tone: "home", title: "Profile photo", options: [
      { label: "Choose a photo", icon: { ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" }, onPress: () => void photo.choosePhoto("library") },
      { label: "Take a photo", icon: { ios: "camera", android: "photo_camera", web: "photo_camera" }, onPress: () => void photo.choosePhoto("camera") },
      ...(user.photoVersion ? [{ label: "Remove photo", icon: { ios: "trash", android: "delete", web: "delete" } as const, destructive: true, onPress: () => void photo.removePhoto() }] : []),
    ] });
  }

  const isFinishing = finish === "1";
  const message = error ?? photo.error;
  return (
    <AccountForm
      title={isFinishing ? "Finish your profile" : "Edit profile"}
      description={isFinishing ? "Pantry accounts now have a name, and a photo if you’d like one." : undefined}
      onBack={isFinishing ? undefined : close}
      footer={isFinishing && !saving ? <AccountLink label="Not now" onPress={close} /> : undefined}
    >
      <ProfileShelf user={user} token={token} busy={photo.busy} />
      <FormButton label={user.photoVersion ? "Change photo" : "Add a photo"} variant="secondary" disabled={photo.busy || saving} onPress={openPhotoMenu} />
      <AccountFields>
        <AccountField autoCapitalize="words" autoComplete="name" label="Name" onChangeText={(value) => { setName(value); setError(null); }}
          onSubmitEditing={() => void save()} returnKeyType="done" textContentType="name" value={name} />
      </AccountFields>
      {message ? <AccountMessage kind="error">{message}</AccountMessage> : null}
      <AccountButton busy={saving} disabled={photo.busy} label="Save" onPress={() => void save()} />
    </AccountForm>
  );
}
