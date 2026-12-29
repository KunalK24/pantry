import { router } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useAuth } from "@/auth/session";
import { AccountForm, AccountLink, AccountMessage } from "@/components/AccountForm";
import ProfileShelf from "@/components/ProfileShelf";
import SignedOutRedirect from "@/components/SignedOutRedirect";
import { FormButton } from "@/components/ui/form";
import { useProfilePhoto } from "@/hooks/useProfilePhoto";

/** The optional last step of creating an account. */
export default function AddPhotoScreen() {
  const { session } = useAuth();
  const { busy, error, choosePhoto } = useProfilePhoto(session?.token ?? "");
  if (!session) return <SignedOutRedirect />;

  const { user, token } = session;
  const finish = () => router.replace("/home");
  return (
    <AccountForm
      title={user.photoVersion ? "Looking good" : "Add a photo?"}
      description={`${user.name ? `Welcome to Pantry, ${user.name}. ` : ""}You can change your photo in Account any time.`}
      footer={user.photoVersion || busy ? undefined : <AccountLink label="Skip for now" onPress={finish} />}
    >
      <ProfileShelf user={user} token={token} busy={busy} />
      {error ? <AccountMessage kind="error">{error}</AccountMessage> : null}
      <View style={styles.buttons}>
        {user.photoVersion ? <>
          <FormButton label="Continue" disabled={busy} onPress={finish} />
          <FormButton label="Choose another" variant="secondary" disabled={busy} onPress={() => void choosePhoto("library")} />
        </> : <>
          <FormButton label="Choose a photo" disabled={busy} onPress={() => void choosePhoto("library")} />
          <FormButton label="Take a photo" variant="secondary" disabled={busy} onPress={() => void choosePhoto("camera")} />
        </>}
      </View>
    </AccountForm>
  );
}

const styles = StyleSheet.create({ buttons: { gap: 10 } });
