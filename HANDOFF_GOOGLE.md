# Handoff: Spotidrive — Google Navigation Connect integration

_Prepared 23 November 2026 for Claude Code. Repo: `C:\Coding\SANDBOX\spotidrive` (remote `github.com/jererigg-it/spotidrive`, private; moved from `M3LTY0/spotidrive` on 23 Nov 2026). Current branch: `dev-main`._

## 1. Your role and working rules

- **You own the Google side of Spotidrive end to end.** The user (Jerry) asked for this part to be fully implemented by Claude: backend routes, Google Cloud configuration, Android/Expo app, testing.
- **Do not take over the Spotify code.** `Apps/Web/src/app/spotify/**` is Jerry's learning project. There he wants hints and reviews, not finished code. Only touch it where the integration strictly needs to (e.g. reading the latest ETA), and say so first.
- Jerry is a SAIT Software Development student, strongest in Java, learning TypeScript/React/Next.js. Use **British English**. He makes typos; infer meaning.
- Windows + **PowerShell**. Use `curl.exe` (not the `curl` alias); line continuation is a backtick.
- On his PC he prefers you to actually do things (terminal/scripts over GUI). For substantial tasks: brief approach → execute → verify → concise summary.
- **Keep `PROGRESS.md` at the repo root** (objectives, done, outstanding, files touched, errors tried, next steps) so work can resume.
- **Ask first** before: installing software, deleting/destructive git or cloud operations, IAM changes beyond those listed here, submitting anything to Google on Jerry's behalf.
- **Never** print, paste or commit secrets, tokens or key files. Don't ask Jerry to paste them into chat.

## 2. Product goal

Spotidrive builds a Spotify playlist that fits a **time budget**. For drives, the budget is the **live ETA from an active Google Maps navigation session**:

1. In the app, Jerry enters a destination and taps Start.
2. The backend creates a Navigation Connect trip; the app opens **Google Maps for Android** with the trip token.
3. Google Maps sends trip updates (ETA, remaining time/distance) to the backend.
4. The backend stores the **initial ETA as an immutable baseline** and **appends** every later estimate as a timestamped event (never overwrite).
5. The Spotify side reads the latest remaining time as its budget.

Do **not** substitute Routes API polling silently. It is only a fallback if Navigation Connect proves impossible, and the trade-off must be explained to Jerry (it is not the ETA Google Maps itself shows).

## 3. Verified facts about Navigation Connect (checked 19–23 Nov 2026 — re-verify if anything fails)

- **Status:** Preview (pre-GA). Limited support; breaking changes possible. **No charge during Preview.** Post-GA: Pro SKU (default) 5,000 free trips/month; Enterprise SKU is triggered by `enableHighFrequencyUpdates`, `enableRemainingRouteReporting` or `enableRouteDeviationReporting`. **Do not enable those**; standard ETA/remaining time doesn't need them. Billing is per trip, on the first trip payload.
- **Platforms:** works only with **Google Maps for Android** (min version 26.14) and Waze. Not iOS Google Maps, browsers, Android Auto, CarPlay or Incognito. One destination per trip (waypoints error).
- **Flow:** backend `CreateTrip` → response includes `authToken.token` → build launch URL:
  `https://www.google.com/maps/dir/?api=1&destination_place_id=PLACE_ID&dir_action=navigate&action_token=TRIP_TOKEN`
  (`destination=<address or lat,lng>` also accepted).
- **Android attribution is mandatory:** the launch Intent must carry `Intent.EXTRA_REFERRER_NAME = "android-app://<verified package name>"`; Google's sample also sets the package `com.google.android.apps.maps`. Missing/invalid ID → trip token authentication fails. **So a plain web link from Next.js won't work; a native Android app is required.**
- **Consent:** Google Maps shows a trip-data-sharing consent prompt (re-confirmed every 12 months). Driver must enable precise location.
- **Data:** live location, trip status/metadata, ETA, remaining distance and time, elapsed time. Delivery by **pull (`GetTrip`)** or **Cloud Pub/Sub**. Update cadence is configurable, not documented as a number.
- **App verification:** required in the Cloud Console (Google Maps Platform → Navigation Connect). Requirements are not documented officially; a third-party blog says it mainly wants the Android package name and takes a few days. **Unknown whether a personal project gets approved. This is the main project risk.**
- Docs: overview `https://developers.google.com/maps/documentation/navigation/connect/overview`, create trip `.../connect/create-trip`, launch `.../connect/launch-navigation-app`, setup `.../connect/setup-overview-requirements`, billing `.../connect/usage-and-billing`, Pub/Sub `.../connect/pubsub`, RPC reference `.../connect/reference/rpc/google.maps.navconnect.v1`.

## 4. Current state (done)

**Google Cloud** (account `jererigg@gmail.com`, the dedicated project account; gcloud is installed at `%LOCALAPPDATA%\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd` and authenticated; Desktop Commander's PowerShell may not have it on PATH, so call it by full path or via `cmd /c`):

- Project ID **`sptidrive`** (missing "o" on purpose, Jerry chose to keep it), display name SpotiDrive. Billing linked.
- `navigationconnect.googleapis.com` **enabled**.
- Service account **`navigationconnect@sptidrive.iam.gserviceaccount.com`** with project roles `roles/iam.serviceAccountTokenCreator` and `roles/navigationconnect.admin`.
- **No JSON key created, on purpose.** Plan: local dev uses ADC **impersonation** (see §6).
- Old project `project-cd64ac5c-eb11-4eec-954` (other account) was shut down 23 Nov. Ignore it.
- **App verification: NOT started.**

**Repo:**
- `Apps/Web`: Next.js 16 App Router, React 19, TypeScript, Tailwind 4. Spotify routes under `src/app/spotify/api/{login,callback,playing,queue,search}/route.ts`, helpers in `src/app/spotify/util/`. Spotify callback redirect is `http://127.0.0.1:3000/...`. Check the code for the exact path, don't trust older notes.
- `@google-cloud/navconnect@^0.5.0` is **already a dependency** of `Apps/Web`. Inspect `node_modules/@google-cloud/navconnect` for the real client class and method names before writing code; don't guess.
- `Apps/Android` contains only `test.txt`. **No Expo app exists yet.** (Jerry mentioned an Expo app "on GitHub"; confirm whether it's elsewhere before scaffolding a new one.)
- Root `.gitignore` covers `node_modules`, `.next/`, `.env*`, `secret/details.ts`, `TokenInfo.txt`.
- ⚠️ `Apps/Web/secret/details.ts` (Spotify client ID/secret) is **still tracked** and pushed to `master`, `main` and `dev-main` despite the ignore rule. Offer to `git rm --cached` it and move values to `Apps/Web/.env.local` (with a placeholder `.env.example`), and recommend rotating the Spotify client secret. Don't rewrite history without explicit agreement.

## 5. Open decisions — ask Jerry before acting on these

1. **Android package name** (e.g. `com.jerry.spotidrive`). Needed for verification and `app.json`; effectively permanent.
2. **Who fills in the verification form.** Jerry, or you in a browser where he's signed in as jererigg. Show him every field and answer before submitting (it may ask for business name / privacy policy URL).
3. **Where the Expo app lives.** Existing one elsewhere vs. scaffold new in `Apps/Android` (folder name is `Android`, not `Mobile`; keep that casing).
4. **Spotify secret clean-up** (§4 warning), yes/no.
5. **Storage for ETA events.** Suggest the simplest thing that persists (e.g. SQLite or a JSON file) for the proof of concept; confirm.

## 6. Implementation plan

**Phase 0: housekeeping.** Create `PROGRESS.md`. Confirm the §5 decisions.

**Phase 1: backend auth (no key file).**
- Grant Jerry's user Token Creator **on the service account** (needed for impersonation; confirm first):
  `gcloud iam service-accounts add-iam-policy-binding navigationconnect@sptidrive.iam.gserviceaccount.com --member=user:jererigg@gmail.com --role=roles/iam.serviceAccountTokenCreator --project=sptidrive`
- Jerry runs: `gcloud auth application-default login --impersonate-service-account=navigationconnect@sptidrive.iam.gserviceaccount.com` (browser sign-in).
- Put non-secret config in `Apps/Web/.env.local`: `GOOGLE_CLOUD_PROJECT=sptidrive`, `ANDROID_PACKAGE_NAME=...`.

**Phase 2: backend routes (`Apps/Web/src/app/google/api/...`, mirroring the `spotify/api` layout).**
- `POST /google/api/trip` → `CreateTrip` (default `TripConfig`, Pro SKU only), persist trip + creation time, return `{ tripId, launchUrl }`.
- `GET /google/api/trip/[id]` → `GetTrip`; append a new ETA snapshot if it changed; return baseline + latest + history.
- `GET /google/api/trip/[id]/budget` (or similar) → latest remaining seconds, for the Spotify side to consume.
- Server-only code; credentials never reach the client. Distinct error statuses (not a catch-all 400).
- Start with pull/polling; consider Pub/Sub only if polling proves inadequate.

**Phase 3: Android app (`Apps/Android`).**
- Expo app with `android.package` set to the verified package name. **Use a development build, not Expo Go:** in Expo Go the referrer would be Expo Go's package, so trip auth would fail.
- `npx expo install expo-dev-client expo-intent-launcher`; build with `npx expo run:android` (needs Android Studio/SDK) or `eas build --profile development --platform android`. Ask Jerry which.
- Launch code (untested; Google's Kotlin sample adapted):
  ```ts
  await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
    data: launchUrl,
    extra: { "android.intent.extra.REFERRER_NAME": "android-app://<package>" },
  });
  ```
  If Google rejects the referrer sent this way, write a small Expo native module (Kotlin) that mirrors Google's sample exactly (`setPackage("com.google.android.apps.maps")` + `EXTRA_REFERRER_NAME`).
- Simple screen: destination input → Start → shows baseline ETA and live updates (poll the backend).

**Phase 4: phone ↔ PC networking.** The phone must reach the Next.js dev server: run `next dev -H 0.0.0.0`, use the PC's LAN IP, allow Node through Windows Firewall. Spotify's redirect URI stays `127.0.0.1`. Don't break it.

**Phase 5: proof of concept (only after verification is approved).** Create trip → launch Maps → accept consent → drive (or short test route) → confirm at least one ETA update is received and stored. Before approval, everything up to the `CreateTrip`/launch step can be built and unit-tested.

## 7. Definition of done for this handoff

A real drive started from the Android app opens Google Maps, the backend records the initial ETA plus later updates, and an endpoint returns the latest remaining time for the playlist budget. All of this with no secrets in Git, `PROGRESS.md` up to date, and a short summary given to Jerry.
