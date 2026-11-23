import type { Mode } from "@/components/context/modeContext";
import type { AuthMethod } from "@/utils/authUtils";

// To point at a different Supabase project, change this URL.
const PROCESS_IMAGE_URL =
  "https://blyytczjahuqsmlfkdpc.supabase.co/functions/v1/processImage";
const TIMEOUT_MS = 60_000;

/** An error whose message is safe to show to the user. */
export class ScanError extends Error {}

function localDate() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Sends the photo to the edge function (and thence OpenAI) and returns the
 * parsed JSON. Plain fetch rather than supabase-js, since the latter doesn't
 * work from an iPhone over LAN.
 */
export async function processImage(
  photoBase64: string,
  mode: Mode,
  authMethod: AuthMethod
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(PROCESS_IMAGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        Authorization: `Bearer ${process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY}`,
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
