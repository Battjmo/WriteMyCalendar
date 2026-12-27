import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AppleAuthentication from "expo-apple-authentication";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

export type AuthMethod = "google" | "apple";

/** The method the user last signed in with, if its token is still stored. */
export async function getAuthMethod(): Promise<AuthMethod | null> {
  try {
    const authMethod = await AsyncStorage.getItem("authMethod");
    if (authMethod === "apple" && (await AsyncStorage.getItem("appleToken"))) {
      return "apple";
    }
    if (
      authMethod === "google" &&
      (await AsyncStorage.getItem("googleToken"))
    ) {
      return "google";
    }
    return null;
  } catch (error) {
    console.error("Error getting auth method:", error);
    return null;
  }
}

/**
 * A fresh identity token (JWT) proving who the user is, for the backend to
 * verify. Google's library refreshes it as needed; Apple's is re-requested
 * from the stored credential, falling back to the one saved at sign-in.
 */
export async function getIdentityToken(
  method: AuthMethod
): Promise<string | null> {
  try {
    if (method === "google") {
      return (await GoogleSignin.getTokens()).idToken;
    }
    const stored = await AsyncStorage.getItem("appleToken");
    const user = await AsyncStorage.getItem("appleUserId");
    if (user) {
      try {
        const refreshed = await AppleAuthentication.refreshAsync({ user });
        if (refreshed.identityToken) {
          await AsyncStorage.setItem("appleToken", refreshed.identityToken);
          return refreshed.identityToken;
        }
      } catch {
        // Fall through to the stored token.
      }
    }
    return stored;
  } catch (error) {
    console.error("Error getting identity token:", error);
    return null;
  }
}
