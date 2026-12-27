import { createRemoteJWKSet, decodeJwt, jwtVerify } from "jose";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);
const APPLE_JWKS = createRemoteJWKSet(
  new URL("https://appleid.apple.com/auth/keys")
);

export interface AuthEnv {
  /** Comma-separated Google OAuth client IDs (iOS and/or web) allowed as `aud`. */
  GOOGLE_CLIENT_IDS: string;
  /** The iOS bundle ID, which Apple uses as `aud`. */
  APPLE_BUNDLE_ID: string;
}

/**
 * Verifies the Google or Apple identity token in the Authorization header.
 * Returns a stable per-user key (`issuer:sub`), or null if the token is
 * missing, malformed, expired, or not issued for this app.
 */
export async function verifyIdentity(
  req: Request,
  env: AuthEnv
): Promise<string | null> {
  const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    // Peek at the (still unverified) issuer only to choose which keys to use.
    const iss = decodeJwt(token).iss;
    if (iss === "https://appleid.apple.com") {
      const { payload } = await jwtVerify(token, APPLE_JWKS, {
        issuer: iss,
        audience: env.APPLE_BUNDLE_ID,
      });
      return payload.sub ? `apple:${payload.sub}` : null;
    }
    if (iss === "https://accounts.google.com" || iss === "accounts.google.com") {
      const { payload } = await jwtVerify(token, GOOGLE_JWKS, {
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience: env.GOOGLE_CLIENT_IDS.split(",").map((s) => s.trim()),
      });
      return payload.sub ? `google:${payload.sub}` : null;
    }
  } catch (error) {
    console.error("token verification failed: ", error);
  }
  return null;
}
