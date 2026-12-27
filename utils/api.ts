import type { Mode } from "@/components/context/modeContext";
import { getIdentityToken, type AuthMethod } from "@/utils/authUtils";

// The Cloudflare Worker in worker/. After `npm run worker`, set this to the
// workers.dev URL that wrangler prints.
const PROCESS_IMAGE_URL =
  "https://writemycalendar-process-image.nhbattjes.workers.dev";
const TIMEOUT_MS = 60_000;

/** An error whose message is safe to show to the user. */
export class ScanError extends Error {}

function localDate() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Sends the photo to the Worker (and thence Claude) and returns the
 * parsed JSON.
 */
export async function processImage(
  photoBase64: string,
  mode: Mode,
  authMethod: AuthMethod
): Promise<unknown> {
  const idToken = await getIdentityToken(authMethod);
  if (!idToken) {
    throw new ScanError("Please sign out and sign in again.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(PROCESS_IMAGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        photo: photoBase64,
        mode,
        authMethod,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        today: localDate(),
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ScanError(
        data?.error ?? `The server had a problem (${res.status}). Try again.`
      );
    }
    if (!data) {
      throw new ScanError(
        "Couldn't read that card. Try again with better light and a flatter angle."
      );
    }
    return data;
  } catch (error) {
    if (error instanceof ScanError) throw error;
    if (controller.signal.aborted) {
      throw new ScanError(
        "That took too long. Check your connection and try again."
      );
    }
    throw new ScanError(
      "Couldn't reach the server. Check your connection and try again."
    );
  } finally {
    clearTimeout(timer);
  }
}
