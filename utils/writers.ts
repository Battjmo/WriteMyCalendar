import * as Calendar from "expo-calendar";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { Share } from "react-native";
import type { AuthMethod } from "@/utils/authUtils";

export interface ScheduleEvent {
  title: string;
  /** ISO strings exactly as the model produced them (usually without offset). */
  startISO: string;
  endISO: string;
  start: Date;
  end: Date;
}

export interface TextNote {
  title: string;
  body: string;
}

/**
 * Normalizes the model's output (Google-shaped or Apple-shaped, one event or
 * many) into a flat list, dropping anything without a title and valid times.
 */
export function toScheduleEvents(parsed: unknown): ScheduleEvent[] {
  const p = parsed as any;
  const list: unknown[] = Array.isArray(p)
    ? p
    : Array.isArray(p?.events)
    ? p.events
    : [p];
  const out: ScheduleEvent[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as any;
    const title = e.summary ?? e.title;
    const startISO = e.start?.dateTime ?? e.startDate;
    const endISO = e.end?.dateTime ?? e.endDate;
    const start = new Date(startISO);
    const end = new Date(endISO);
    if (
      typeof title !== "string" ||
      !title.trim() ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime())
    ) {
      continue;
    }
    out.push({ title: title.trim(), startISO, endISO, start, end });
  }
  return out;
}

export function toTextNote(parsed: unknown): TextNote | null {
  const p = parsed as any;
  if (!p || typeof p !== "object") return null;
  const rawBody = p.body ?? p.content ?? "";
  const body =
    typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody, null, 2);
  const title = String(p.name ?? p.title ?? "").trim() || "Untitled";
  if (!body.trim() && title === "Untitled") return null;
  return { title, body };
}

async function googleAccessToken() {
  // getTokens() refreshes an expired access token for us.
  const { accessToken } = await GoogleSignin.getTokens();
  return accessToken;
}

async function addEventsToGoogleCalendar(events: ScheduleEvent[]) {
  const token = await googleAccessToken();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let added = 0;
  const failed: string[] = [];
  for (const event of events) {
    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          summary: event.title,
          start: { dateTime: event.startISO, timeZone },
          end: { dateTime: event.endISO, timeZone },
        }),
      }
    );
    if (res.ok) added += 1;
    else failed.push(event.title);
  }
  if (failed.length) {
    throw new Error(
      added
        ? `Added ${added}, but Google Calendar rejected: ${failed.join(", ")}.`
        : "Google Calendar rejected the events. Try signing out and back in."
    );
  }
  return added;
}

// There is no Apple Calendar web API - the Apple token is only a Sign In with
// Apple identity JWT. Instead we write to the device's calendar via EventKit
// (expo-calendar), which is a device permission rather than an OAuth scope.
async function addEventsToDeviceCalendar(events: ScheduleEvent[]) {
  const { status } = await Calendar.requestCalendarPermissions();
  if (status !== "granted") {
    throw new Error(
      "Calendar access is off. Enable it for WriteMyCalendar in Settings."
    );
  }
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  let target = calendars.find((cal) => cal.allowsModifications);
  if (!target) {
    try {
      target = Calendar.getDefaultCalendarSync();
    } catch {
      throw new Error("No writable calendar found on this device.");
    }
  }
  let added = 0;
  for (const event of events) {
    await target.createEvent({
      title: event.title,
      startDate: event.start,
      endDate: event.end,
    });
    added += 1;
  }
  return added;
}

async function addTextToGoogleDrive(note: TextNote) {
  const token = await googleAccessToken();
  const upload = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=media",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "text/plain" },
      body: note.body,
    }
  );
  const file = await upload.json().catch(() => null);
  if (!upload.ok || !file?.id) {
    throw new Error("Couldn't save to Google Drive. Try again.");
  }
  const rename = await fetch(
    `https://www.googleapis.com/drive/v3/files/${file.id}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: note.title }),
    }
  );
  if (!rename.ok) {
    throw new Error("Saved the note, but couldn't give it a title.");
  }
}

/** Writes the events for whichever account the user signed in with. */
export async function saveEvents(method: AuthMethod, events: ScheduleEvent[]) {
  const count =
    method === "google"
      ? await addEventsToGoogleCalendar(events)
      : await addEventsToDeviceCalendar(events);
  const where = method === "google" ? "Google Calendar" : "your calendar";
  return `Added ${count} event${count === 1 ? "" : "s"} to ${where}.`;
}

/** Saves the note to Google Drive, or hands it to the iOS share sheet. */
export async function saveNote(method: AuthMethod, note: TextNote) {
  if (method === "google") {
    await addTextToGoogleDrive(note);
    return "Saved to Google Drive.";
  }
  // Apple exposes no write API for Notes, so hand off to the share sheet and
  // let the user tap "Notes".
  const result = await Share.share({
    title: note.title,
    message: `${note.title}\n\n${note.body}`,
  });
  return result.action === Share.dismissedAction
    ? "Note not saved."
    : "Note shared.";
}
