import { isAcceptedInvite, isFriendInvitePreview, isInviteToken, type Friend, type FriendInvitePreview } from "@pantry/shared/friends";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

import { ApiError, postJson } from "@/api/client";
import { useAuth, type Session } from "@/auth/session";
import { AccountForm } from "@/components/AccountForm";
import { Banner, FormButton } from "@/components/ui/form";
import { keepPendingInvite } from "@/friends/pending-invite";
import { leaveFriendsScreen } from "@/navigation/back";
import { openFriendsRecipes, openMyRecipes } from "@/navigation/friends";
import { colors } from "@/theme/colors";
import { sansFont } from "@/theme/typography";

/** Shows who sent an invite, and adds them. It can be opened before signing in. */
export default function AcceptInviteScreen({ token, session }: { token: string; session: Session | null }) {
  const { clearSession } = useAuth();
  const [preview, setPreview] = useState<FriendInvitePreview | null>(null);
  const [friend, setFriend] = useState<Friend | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; needsName: boolean } | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sessionToken = session?.token;
  const isComplete = isInviteToken(token);

  useFocusEffect(useCallback(() => {
    if (!isComplete || friend) return;
    let active = true;
    postJson("/api/friends/invites/preview", { token }, isFriendInvitePreview, sessionToken).then((result) => {
      if (!active) return;
      setPreview(result);
      setLoadError(null);
    }, (caught: unknown) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setLoadError(caught instanceof Error ? caught.message : "Unable to open this invite.");
    });
    return () => { active = false; };
    // Changing attempt asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, clearSession, friend, isComplete, sessionToken, token]));

  async function accept() {
    if (!sessionToken || accepting) return;
    setAccepting(true);
    setError(null);
    try {
      setFriend((await postJson("/api/friends/invites/accept", { token }, isAcceptedInvite, sessionToken)).friend);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) { clearSession(); return; }
      setError({ message: caught instanceof Error ? caught.message : "Unable to accept this invite.", needsName: caught instanceof ApiError && caught.status === 409 });
    } finally {
      setAccepting(false);
    }
  }

  function signIn() {
    keepPendingInvite(token);
    router.replace("/");
  }

  if (friend) {
    return <AccountForm title={`You and ${friend.name} are friends`} description={`To share a recipe, open it and turn on “Share with friends”. ${friend.name} can’t see any until you do.`} foods={["bowl", "bread", "basil"]}>
      <View style={styles.buttons}>
        <FormButton label="Open my recipes" onPress={() => openMyRecipes("all")} />
        <FormButton label="See their recipes" variant="secondary" onPress={() => openFriendsRecipes(friend.id)} />
      </View>
    </AccountForm>;
  }
  if (!isComplete || (loadError && !preview)) {
    return <AccountForm title="This invite didn’t open" description={isComplete ? loadError ?? "" : "This invite link is incomplete. Ask your friend to send it again."} foods={["jar"]}>
      <View style={styles.buttons}>
        {isComplete ? <FormButton label="Try again" onPress={() => { setLoadError(null); setAttempt((value) => value + 1); }} /> : null}
        <FormButton label="Go to Pantry" variant="secondary" onPress={() => router.replace("/")} />
      </View>
    </AccountForm>;
  }
  if (!preview) {
    return <View style={styles.loading}><ActivityIndicator accessibilityLabel="Opening your invite" color={colors.primary} /></View>;
  }

  const { inviter: { name, photo }, state } = preview;
  const isOpen = state === "ready" || state === "signed-out";
  return <AccountForm foods={["bowl", "bread", "basil"]}
    title={state === "own" ? "This is your own invite" : state === "already-friends" ? `You’re already friends with ${name}` : `Share recipes with ${name}?`}
    description={state === "own" ? "Send this link to the person you want to add. It works once."
      : state === "already-friends" ? "You can both see what the other shares."
        : `You’ll see the recipes ${name} shares. ${name} will see your name, your photo and only the recipes you share.`}>
    {isOpen && photo ? <Image accessible={false} source={{ uri: photo }} style={styles.photo} /> : null}
    {error ? <Banner>{error.message}</Banner> : null}
    <View style={styles.buttons}>
      {error?.needsName ? <FormButton label="Add your name" onPress={() => { setError(null); router.push("/edit-profile"); }} />
        : state === "ready" ? <FormButton label={`Add ${name}`} busy={accepting} onPress={() => void accept()} />
          : state === "signed-out" ? <FormButton label="Sign in to accept" onPress={signIn} />
            : <FormButton label="See recipes from friends" onPress={() => openFriendsRecipes()} />}
      {isOpen ? <FormButton label="Not now" variant="secondary" disabled={accepting} onPress={() => session ? leaveFriendsScreen() : router.replace("/")} /> : null}
    </View>
    {state === "signed-out" ? <Text style={styles.note}>New to Pantry? It’s invitation-only while we test it. Open the link in Safari to request access.</Text> : null}
  </AccountForm>;
}

const styles = StyleSheet.create({
  loading: { alignItems: "center", backgroundColor: colors.background, flex: 1, justifyContent: "center" },
  photo: { alignSelf: "center", borderRadius: 48, height: 96, width: 96 },
  buttons: { gap: 10 },
  note: { color: colors.textMuted, fontFamily: sansFont, fontSize: 14, lineHeight: 20, textAlign: "center" },
});
