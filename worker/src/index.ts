import { verifyIdentity, type AuthEnv } from "./auth";

// Placeholders filled in per request: {{TZ}} (IANA timezone) and {{TODAY}} (YYYY-MM-DD, the user's local date).
const CALENDAR_CONTEXT =
  "Today's date is {{TODAY}}. If the date on the card has no year, use the year that puts it closest to today. ";

const prompts: { [key: string]: string } = {
  googleCalendar:
    CALENDAR_CONTEXT +
    "I have attached a notecard with my schedule for today on it. The date is in the top right corner. The schedule is left-aligned. Each line contains a start and end time, separated by a hyphen, then a colon, then the task assigned to that time. Lines with mistakes are scribbled out. Please create the JSON object or objects that would be required to populate a Google Calendar, for the date provided, with this schedule. Don't include anything other than the JSON object. Each event should include a summary, a start object with a dateTime (ISO 8601, no UTC offset) and timeZone \"{{TZ}}\", and an end object with the same.",
  appleCalendar:
    CALENDAR_CONTEXT +
    "I have attached a notecard with my schedule for today on it. The date is in the top right corner. The schedule is left-aligned. Each line contains a start and end time, separated by a hyphen, then a colon, then the task assigned to that time. Lines with mistakes are scribbled out. Please create the JSON object or objects that would be required to populate an Apple Calendar, for the date provided, with this schedule. Don't include anything other than the JSON object. Each event should include a title, startDate, and endDate in ISO 8601 format without a UTC offset (the times are local to the {{TZ}} timezone).",
  googleText:
    "I have attached a photo of a piece of paper with some handwritten notes on it. Please create the JSON Object or objects that would be required to create a text document in Google Drive and populate it with this information using the Google Drive API. The first line of the note should be used as the name of the document. Do not include that line in the body. Also always return the body as a string, not an object. Don't include anything other than the JSON object.",
  appleNotes:
    "I have attached a photo of a piece of paper with some handwritten notes on it. Please create the JSON Object that would be required to create a note in Apple Notes and populate it with this information. The first line of the note should be used as the title of the note. Do not include that line in the body. Return the JSON object with 'title' and 'body' fields, where 'body' is a string containing the note content. Don't include anything other than the JSON object.",
};

const defaultPrompt = prompts.googleCalendar;
const JSON_HEADERS = { "Content-Type": "application/json" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

// The model usually wraps its answer in a ```json fence, but not always.
function extractJson(content: string) {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return JSON.parse((fenced ? fenced[1] : content).trim());
}

interface Env extends AuthEnv {
  ANTHROPIC_API_KEY: string;
  LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }
    const user = await verifyIdentity(req, env);
    if (!user) {
      return json({ error: "Please sign in again." }, 401);
    }
    const { success } = await env.LIMITER.limit({ key: user });
    if (!success) {
      return json({ error: "Too many scans. Wait a minute and try again." }, 429);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid request body" }, 400);
    }
    const { photo, mode, authMethod, timezone, today } = body ?? {};
    if (!photo || typeof photo !== "string") {
      return json({ error: "No photo provided" }, 400);
    }

    const promptKey =
      typeof mode === "string" && mode
        ? `${authMethod}${mode.charAt(0).toUpperCase()}${mode.slice(1)}`
        : "";
    const prompt = (prompts[promptKey] || defaultPrompt)
      .replaceAll("{{TZ}}", timezone || "America/Los_Angeles")
      .replaceAll("{{TODAY}}", today || new Date().toISOString().slice(0, 10));
    console.log("mode:", mode, "authMethod:", authMethod);

    let content: string | undefined;
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-5-5",
          max_tokens: 4096,
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: "image/jpeg",
                    data: photo,
                  },
                },
                { type: "text", text: prompt },
              ],
            },
          ],
        }),
      });
      if (!res.ok) {
        console.error("anthropic error: ", res.status, await res.text());
        return json({ error: "Couldn't process the image. Try again." }, 502);
      }
      const data = (await res.json()) as any;
      content = data?.content?.find((b: any) => b.type === "text")?.text;
    } catch (error) {
      console.error("anthropic error: ", error);
      return json({ error: "Couldn't process the image. Try again." }, 502);
    }

    if (!content) {
      return json({ error: "The model returned nothing" }, 502);
    }
    try {
      return json(extractJson(content));
    } catch (parseError) {
      console.error("parse error: ", parseError);
      return json({ error: "Couldn't read that card. Try again." }, 422);
    }
  },
};
