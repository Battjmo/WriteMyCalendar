import AsyncStorage from "@react-native-async-storage/async-storage";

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
