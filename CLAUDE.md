# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

WriteMyCalendar turns a photo of a handwritten daily schedule notecard into real calendar events (or a text note). Flow: open the app → sign in with Google or Apple → photograph a notecard in the camera view → the photo is sent to a backend function that asks Claude's vision model to transcribe it into structured JSON → the app writes that JSON to the user's Google Calendar (or Google Docs, in "text" mode).

## Commands

- `npm start` — start the Expo dev server (Metro)
- `npm run ios` / `npm run android` / `npm run web` — run on a platform via `expo run:*` / `expo start --web`
- `npm test` — run Jest in watch mode (`jest-expo` preset)
  - single file: `npx jest components/__tests__/ThemedText-test.tsx`
  - single test by name: `npx jest -t "test name"`
- `npm run lint` — `expo lint`
- `npm run worker` — deploy the Cloudflare Worker in `worker/` (`wrangler deploy`); local dev: `cd worker && npm run dev`

## Architecture

**Routing**: Expo Router, file-based, under `app/`. `app/_layout.tsx` wraps everything in `AuthProvider`, `ModeProvider` and a navigation `ThemeProvider`; `app/(tabs)/` holds two tabs: `index.tsx` (Scan) and `settings.tsx`. The Scan screen is a small state machine (`idle → processing → review → saving`): it shows `SignInScreen` when signed out, otherwise the camera; after a photo is parsed, `ReviewSheet` lets the user check/edit/remove results before anything is written. With `EXPO_PUBLIC_E2E=true` it skips sign-in and renders a camera placeholder for Detox.

**Mode context**: `components/context/modeContext.tsx` is a small reducer (`CHANGE_MODE`), persisted to `AsyncStorage` under `"mode"` (the wrapped `dispatch` does the persisting). Mode is `"calendar"` or `"text"`; it picks the OpenAI prompt server-side and the write path client-side. `components/ModeToggle.tsx` is the UI for it.

**Auth**: `components/context/authContext.tsx` (`useAuth()`) owns sign-in state. Two parallel flows, not a unified abstraction: Google (`@react-native-google-signin/google-signin`, scopes `calendar.events` + `drive.file`) and Apple (`expo-apple-authentication`). Last sign-in wins and writes `authMethod` (`"google"` | `"apple"`), a token (`googleToken`/`appleToken`) and `userEmail` to `AsyncStorage`; on launch the stored session is revalidated (Google silent sign-in, Apple credential state). `utils/authUtils.ts#getAuthMethod()` reads `authMethod` and confirms the token exists. Google writes call `GoogleSignin.getTokens()` at write time so the access token is always fresh.

**Writing results** (`utils/writers.ts`): `toScheduleEvents`/`toTextNote` normalize the model's JSON (Google- or Apple-shaped); `saveEvents`/`saveNote` dispatch on auth method. Google → Calendar API (`primary` calendar) / Drive API. Apple → on-device calendar via `expo-calendar` (EventKit), and the iOS share sheet for notes (Apple has no Notes API). All throw on failure; the Scan screen shows the message.

**Image processing backend**: `utils/api.ts#processImage` POSTs the photo (plus mode, auth method, device timezone, local date) to `worker/src/index.ts`, a Cloudflare Worker. The URL is hardcoded in `utils/api.ts` (not env-driven; set it to the workers.dev URL after deploying). The Worker first verifies the caller's Google/Apple identity token (`worker/src/auth.ts`, sent as `Authorization: Bearer`; client side `utils/authUtils.ts#getIdentityToken`) and rate-limits per user (10/min, `ratelimits` binding in `wrangler.jsonc`); allowed audiences are the `vars` there. It then picks a prompt keyed by `${authMethod}${Mode}` (e.g. `googleCalendar`, `appleNotes`), fills in `{{TZ}}`/`{{TODAY}}`, sends photo + prompt to Anthropic's Messages API (`claude-sonnet-5-5`), and returns the parsed JSON (422 if the output can't be parsed). Requires `ANTHROPIC_API_KEY` as a Worker secret (`npx wrangler secret put ANTHROPIC_API_KEY` in `worker/`; `worker/.dev.vars` for local dev).

**Env vars**: `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` are injected per build profile in `eas.json` (development, preview and production all carry them) rather than a local `.env`.

**Path alias**: `@/*` maps to the repo root (`tsconfig.json`), e.g. `@/utils/authUtils`, `@/components/...`.
