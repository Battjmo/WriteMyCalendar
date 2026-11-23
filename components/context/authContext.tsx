import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AppleAuthentication from "expo-apple-authentication";
import {
  GoogleSignin,
  isSuccessResponse,
} from "@react-native-google-signin/google-signin";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AuthMethod, getAuthMethod } from "@/utils/authUtils";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  // Only files this app creates; much easier to get through Google's review
  // than the full "drive" scope.
  "https://www.googleapis.com/auth/drive.file",
];

const AUTH_KEYS = [
  "authMethod",
  "googleToken",
  "appleToken",
  "appleUserId",
  "userEmail",
];

interface AuthContextValue {
  /** True until the stored session has been checked on startup. */
  loading: boolean;
  method: AuthMethod | null;
  email: string | null;
  /** Resolves with false if the user cancelled; throws on real failures. */
  signInWithGoogle: () => Promise<boolean>;
  signInWithApple: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function storeGoogleSession(email: string) {
  const { accessToken } = await GoogleSignin.getTokens();
  await AsyncStorage.multiRemove(["appleToken", "appleUserId"]);
  await AsyncStorage.multiSet([
    ["authMethod", "google"],
    ["googleToken", accessToken],
    ["userEmail", email],
  ]);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<AuthMethod | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setMethod(await getAuthMethod());
    setEmail(await AsyncStorage.getItem("userEmail"));
  }, []);

  const clearSession = useCallback(async () => {
    await AsyncStorage.multiRemove(AUTH_KEYS);
    setMethod(null);
    setEmail(null);
  }, []);

  // Restore (and validate) any previous session on launch.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      GoogleSignin.configure({ scopes: GOOGLE_SCOPES });
      try {
        const stored = await getAuthMethod();
        if (stored === "google") {
          try {
            const res = await GoogleSignin.signInSilently();
            if (res.type === "success") {
              await storeGoogleSession(res.data.user.email);
            } else {
              await AsyncStorage.multiRemove(AUTH_KEYS);
            }
          } catch {
            // Offline or a transient error: keep the stored session.
          }
        } else if (stored === "apple") {
          const userId = await AsyncStorage.getItem("appleUserId");
          if (userId) {
            try {
              const state = await AppleAuthentication.getCredentialStateAsync(
                userId
              );
              if (
                state === AppleAuthentication.AppleAuthenticationCredentialState.REVOKED ||
                state === AppleAuthentication.AppleAuthenticationCredentialState.NOT_FOUND
              ) {
                await AsyncStorage.multiRemove(AUTH_KEYS);
              }
            } catch {
              // Ignore; treat as still signed in.
            }
          }
        }
        if (!cancelled) await refresh();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const signInWithGoogle = useCallback(async () => {
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return false;
    await storeGoogleSession(res.data.user.email);
    await refresh();
    return true;
  }, [refresh]);

  const signInWithApple = useCallback(async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        throw new Error("Apple sign-in failed: no identity token");
      }
      await AsyncStorage.multiRemove(["googleToken", "userEmail"]);
      await AsyncStorage.multiSet([
        ["authMethod", "apple"],
        ["appleToken", credential.identityToken],
        ["appleUserId", credential.user],
      ]);
      // Apple only returns the email on the very first sign-in.
      if (credential.email) {
        await AsyncStorage.setItem("userEmail", credential.email);
      }
      await refresh();
      return true;
    } catch (e: any) {
      if (e?.code === "ERR_REQUEST_CANCELED" || e?.code === "ERR_CANCELED") {
        return false;
      }
      throw e;
    }
  }, [refresh]);

  const signOut = useCallback(async () => {
    try {
      await GoogleSignin.signOut();
    } catch {
      // Not signed in with Google; nothing to do.
    }
    await clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      loading,
      method,
      email,
      signInWithGoogle,
      signInWithApple,
      signOut,
    }),
    [loading, method, email, signInWithGoogle, signInWithApple, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
