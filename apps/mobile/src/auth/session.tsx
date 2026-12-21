import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { Alert, AppState, Platform } from "react-native";

import { ApiError, clearApiCache, postJson, postNoContent } from "@/api/client";
import { clearRecipeImportWork } from "@/recipes/import";

export type PublicUser = { id: string; email: string };
export type Session = { user: PublicUser; token: string; expiresAt: string };
type SignOutNotice = { kind: "confirmed" | "unconfirmed"; message: string };

type AuthContextValue = {
  session: Session | null;
  signOutNotice: SignOutNotice | null;
  signIn: (email: string, password: string) => Promise<void>;
  /** Open sign-up; the server decides whether new accounts are allowed. */
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  clearSession: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const SESSION_KEY = "pantry.mobile.session.v1";
let storageQueue: Promise<void> = Promise.resolve();

function writeStoredSession(session: Session | null) {
  const write = storageQueue.catch(() => undefined).then(() => {
    if (Platform.OS === "web") return;
    if (!session) return SecureStore.deleteItemAsync(SESSION_KEY);
    return SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), Platform.OS === "ios"
      ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY } : undefined);
  });
  storageQueue = write;
  return write;
}

function isSessionResponse(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  if (!("user" in value) || typeof value.user !== "object" || value.user === null) return false;
  const user = value.user;
  return (
    "id" in user && typeof user.id === "string" &&
    "email" in user && typeof user.email === "string" &&
    "token" in value && typeof value.token === "string" && value.token.length > 0 &&
    "expiresAt" in value && typeof value.expiresAt === "string" &&
    Number.isFinite(Date.parse(value.expiresAt))
  );
}

function restoreSession(): Session | null {
  if (Platform.OS === "web") return null;
  let stored: string | null;
  try {
    stored = SecureStore.getItem(SESSION_KEY);
  } catch {
    return null;
  }
  if (!stored) return null;
  try {
    const parsed: unknown = JSON.parse(stored);
    if (isSessionResponse(parsed) && Date.parse(parsed.expiresAt) > Date.now()) return parsed;
  } catch { /* Remove corrupt stored sessions below. */ }
  void writeStoredSession(null).catch(() => undefined);
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(restoreSession);
  const [signOutNotice, setSignOutNotice] = useState<SignOutNotice | null>(null);

  const clearSession = useCallback(() => {
    clearApiCache();
    clearRecipeImportWork();
    setSession(null);
    setSignOutNotice({ kind: "confirmed", message: "Your session ended. Sign in again." });
    void writeStoredSession(null).catch(() => {
      setSignOutNotice({ kind: "unconfirmed", message: "Your session ended, but the saved sign-in could not be removed from this device." });
    });
  }, []);

  useEffect(() => {
    if (!session) return;
    const expireSession = () => {
      if (Date.parse(session.expiresAt) > Date.now()) return;
      setSignOutNotice({ kind: "confirmed", message: "Your session expired. Sign in again." });
      setSession(null);
      clearApiCache();
      clearRecipeImportWork();
      void writeStoredSession(null).catch(() => {
        setSignOutNotice({ kind: "unconfirmed", message: "Your session expired, but the saved sign-in could not be removed from this device." });
      });
    };
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const scheduleExpiry = () => {
      const remainingMs = Date.parse(session.expiresAt) - Date.now();
      if (remainingMs <= 0) {
        expireSession();
      } else {
        timeout = setTimeout(scheduleExpiry, Math.min(remainingMs, 2_147_483_647));
      }
    };
    scheduleExpiry();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") expireSession();
    });
    return () => {
      if (timeout) clearTimeout(timeout);
      subscription.remove();
    };
  }, [session]);

  async function signIn(email: string, password: string) {
    clearApiCache();
    clearRecipeImportWork();
    const result = await postJson(
      "/api/mobile/auth/sign-in",
      { email, password },
      isSessionResponse,
    );
    try {
      await writeStoredSession(result);
    } catch {
      Alert.alert("Sign-in not saved", "You can use Pantry now, but may need to sign in again after restarting the app.");
    }
    setSignOutNotice(null);
    setSession(result);
  }

  async function signUp(email: string, password: string) {
    clearApiCache();
    clearRecipeImportWork();
    const result = await postJson(
      "/api/mobile/auth/sign-up",
      { email, password },
      isSessionResponse,
    );
    try {
      await writeStoredSession(result);
    } catch {
      Alert.alert("Sign-in not saved", "You can use Pantry now, but may need to sign in again after restarting the app.");
    }
    setSignOutNotice(null);
    setSession(result);
  }

  async function signOut() {
    if (!session) return;
    clearApiCache();
    clearRecipeImportWork();
    const token = session.token;
    let notice: SignOutNotice = {
      kind: "confirmed",
      message: "Signed out on this device. The server session is no longer active.",
    };
    let storageFailed = false;
    try {
      await writeStoredSession(null);
    } catch {
      storageFailed = true;
    }
    setSession(null);
    try {
      await postNoContent("/api/mobile/auth/sign-out", token);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        notice = {
          kind: "unconfirmed",
          message: "Signed out on this device. Server sign-out could not be confirmed, so this session may remain active until it expires.",
        };
      }
    } finally {
      if (storageFailed) {
        notice = {
          kind: "unconfirmed",
          message: "Signed out here, but the saved sign-in could not be removed from this device.",
        };
      }
      setSignOutNotice(notice);
    }
  }

  async function deleteAccount(password: string) {
    if (!session) return;
    // Large accounts can take longer than an ordinary request.
    await postNoContent("/api/account/delete", session.token, { password }, 40_000);
    clearApiCache();
    clearRecipeImportWork();
    let notice: SignOutNotice = { kind: "confirmed", message: "Your account and its data have been deleted." };
    try {
      await writeStoredSession(null);
    } catch {
      notice = {
        kind: "unconfirmed",
        message: "Your account was deleted, but the saved sign-in could not be removed from this device.",
      };
    }
    setSignOutNotice(notice);
    setSession(null);
  }

  return (
    <AuthContext.Provider value={{ session, signOutNotice, signIn, signUp, signOut, deleteAccount, clearSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is missing");
  return context;
}
