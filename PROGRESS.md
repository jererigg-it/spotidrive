# Spotidrive: Google Navigation Connect progress / handoff

_Last updated 31 Dec 2026 (session 17). For the next Claude Code session._

## Where things stand (29 Dec 2026)
- **Fitting songs to a real drive works; stopping on arrival didn't.** On the first drive our last song ended 22 s before Maps registered the arrival, but Spotify then played on and was never paused. Fixed on 29 Dec and tested in simulated drives only (Session 14).
- **What's running:** the live server is on the spare Windows 11 PC, with the same server code as `dev-serious` (29 Dec). `dev-main` was merged into `main` on 29 Dec and deleted; **new work goes on `dev-serious`**.
- **The app:** one trip screen that shows one step at a time: where to, music, what happens on arrival, then the trip. Settings is a button at the top right. "Add a song" is on the driving screen.
- **Themes: Road and Tape are live** on the server and the S23 (Session 15), and merged into `main` on 29 Dec (pull requests 9 and 10). **The A52s still has the old app**, which should keep working with the new server but hasn't been tried.
- **Feedback box in Settings: live** on the server and the S23 (Session 16). Sending from a real phone is the one step not tried.
- **Tests:** 188, run with `npm run test:google` from `Apps/Web`. They include the app's own rule for which step to show.

**Not tried for real yet**
- Sending feedback from a phone. Everything up to the Send button is checked on the S23.
- The music stopping after arriving, since the fix.
- The new song choice near the end ("Still playing on arrival", Session 14).
- A whole drive with the new layout or the themes.
- The app going dark with the phone. Night was tested by forcing it in the code.
- "Stop music" pausing the real Spotify.
- "Add a song" while music is playing. The search and adding a song work on the S23; the DJ planning around it is only simulated.
- Favourites, and the "Keep the music going" ending, on a drive.
- Following a real walk, bike ride, bus or train.

**Known gaps**
- If Maps is already navigating, it ignores a new trip. The app says so in a note, but can't detect it.
- If Android closes the app before navigation starts, the link to Maps is lost and the place has to be entered again.
- Songs queued from Spotify itself aren't noticed by the DJ.

**Next:** Jerry wants more polish before inviting beta testers. Session 12 has the list for testers. `NEXT_SESSION.md` is from 4 Dec and out of date.

## Read first
- **`HANDOFF_GOOGLE.md`** (repo root) is the original brief. Its working rules still apply:
  - British English.
  - PowerShell, and use `curl.exe`.
  - Ask before installs, destructive git/cloud operations, IAM changes, or submitting anything to Google.
  - Never print or commit secrets.
  - **Claude may write any code, Spotify side included (Jerry, 28 Dec).** Get his approval before major decisions, explain the code as you go, and let him try fixing breakages first.
- Jerry wants to be **told about every new file** you create. List them as you go and in your summary.
- Keep this file up to date as you work.

## Objective
Start a drive from the Android app and open Google Maps with a Navigation Connect trip. Record the initial ETA as an immutable baseline plus every later estimate. Expose the latest remaining time as the Spotify playlist budget.

## App registration (solved: approved 23 Nov, kept for reference)
`POST /google/api/trip` authenticates fine but Google returns:

> 403 PERMISSION_DENIED: "ANDROID app com.jererigg.spotidrive is not registered for NavConnect. Visit https://console.cloud.google.com/google/maps-apis/credentials"

So the app must be registered/verified in the Cloud Console before **any** trip can be created, including test trips. Nothing past this point can be tested against Google until it is approved.

**Agreed approach:**
- Jerry fills in the form himself.
- Claude guides him and checks every field before he submits.
- Browser automation didn't work: Jerry uses **Vivaldi**, not Chrome, and the Claude-in-Chrome tab group kept disappearing. Don't retry it unless Jerry installs the extension in Google Chrome.

**For the form:**
- Package name: `com.jererigg.spotidrive`.
- It may ask for a **SHA-1 signing-certificate fingerprint**. Not yet worked out. Determine which keystore the Expo development build will sign with:
  - after `npx expo prebuild`, check `Apps/Android/android/app/build.gradle` → `signingConfigs.debug`
  - then run `keytool -list -v -keystore <path> -alias androiddebugkey -storepass android -keypass android`
  - Prefer a keystore unique to Jerry over the shared React Native template keystore. Ask Jerry before generating a new one.
- If it asks for business name, privacy policy URL etc., draft answers and confirm them with Jerry.

## Session 2 (23 Nov, Claude Code desktop)
- Build route decided: **local** (`npx expo run:android`).
- `app.json`: set `expo.android.package = "com.jererigg.spotidrive"`. Ran `npm install` in `Apps/Android`.
- Ran `npx expo prebuild --platform android`. It generated `Apps/Android/android/` (gitignored via `/android`; regenerated by prebuild, never hand-edit). It also changed the `android`/`ios` scripts in `package.json` to `expo run:*`.
- Debug signing: `android/app/build.gradle` → `signingConfigs.debug` uses `android/app/debug.keystore`. That is the **shared React Native template keystore** (CN=Android Debug, valid from 2013, SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`). It is public, so **don't register this SHA-1**.
- There's no `%USERPROFILE%\.android\debug.keystore`.
- **Personal debug keystore (Jerry approved):**
  - `Apps/Android/keystore/spotidrive-debug.keystore`: PKCS12, alias `androiddebugkey`, store/key password `android` (the standard debug convention), CN=Spotidrive Debug, O=jererigg, C=CA, valid until 2054.
  - Gitignored (`/keystore/` and `*.keystore` in `Apps/Android/.gitignore`). **Jerry should back it up.** Losing it means re-registering a new SHA-1.
  - Config plugin `Apps/Android/plugins/withDebugKeystore.js` (registered in `app.json` → `plugins`) rewrites `signingConfigs.debug.storeFile` to `../../keystore/spotidrive-debug.keystore` on every prebuild. It throws if the template line changes.
  - Verified with `gradlew :app:signingReport`: debug variant → that store.
  - **SHA-1 to register: `09:0E:FA:57:1E:9E:80:25:9B:35:4B:CC:A5:0B:0B:41:F1:BD:AB:AF`**
  - Note: the release build type also uses `signingConfigs.debug` (template default). Fine for the PoC; needs a real release key before any store release.
- Gradle from a fresh shell needs `JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"` and `ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk`. Otherwise you get "SDK location not found".
- New files this session: `Apps/Android/plugins/withDebugKeystore.js`, `Apps/Android/keystore/spotidrive-debug.keystore` (ignored), `Apps/Android/android/**` (generated, ignored).
- **Verification form, per docs (`connect/setup-api`, read 23 Nov):** start at Keys & Credentials → "Navigation Connect Keys and Credentials" → "Start verification".
  - Fields: Business or app name (shown to users), Application identifier (package name), iOS universal link (n/a), Waze logo (optional), **Privacy policy link (required; shown on the consent screen)**, additional data controllers (optional), a US-trips data-compliance checkbox, and "All the information is accurate".
  - **Can't be edited after submitting.** Takes 1–3 business days. Google may email asking for a payment profile ID or an Android (Play Console) developer ID.
  - **No SHA-1 field is documented**, so the personal keystore is good practice but wasn't needed for the form.
- Cloud Console Keys & Credentials reviewed (read-only, 23 Nov): the service account is present, there are no OAuth clients (correct; ignore the "Configure consent screen" banner), and verification isn't started. An auto-created "Maps Platform API Key" (32 APIs) is unused by Spotidrive. **Jerry chose to leave it.**
- **Verification SUBMITTED 23 Nov 2026.** Keys & Credentials shows `Pending | com.jererigg.spotidrive | Android`. Expect an email in 1–2 working days. If Google asks for a payment profile ID or Play Console developer ID, check with Jerry before paying anything.
  - The gist was updated to "SpotiDrive" (file `privacy.md`, public).
  - The gist text is Jerry's final version and differs slightly from `docs/privacy-policy.md`. **The gist is the source of truth**; sync the repo copy from it if needed.
- After approval: `POST /google/api/trip` should stop returning 403. Re-test, then the PoC drive.
- **Verification form in progress (23 Nov):**
  - Step 1 (App details): app name `SpotiDrive` (Jerry's choice; the policy was updated to match), Android, application ID `com.jererigg.spotidrive`, logos skipped. Note: logos are optional, light and dark, 128×128 JPG/PNG ≤20 KB, and are shown in Google Maps too.
  - Step 2 (privacy) needs a policy URL. Draft written at `docs/privacy-policy.md` (new file): Jerry fills in `[CONTACT EMAIL]`, then publishes it as a public Gist. It says no location is stored, which matches `tripStore.ts`. Keep it in sync if storage changes.
  - Additional data controllers: blank. US-trips box: unticked.
  - Policy published: https://gist.github.com/M3LTY0/7b5df9500b9622496a18a6270af87ac7. It's readable signed out, and the contact is filled in. It was saved as `gistfile1.txt`, so the Markdown isn't rendered (cosmetic; renaming the file keeps the URL). Step 2 checked and correct.
- **Ordering decision (Jerry, 23 Nov): the Expo Start screen comes last, after both the Google and Spotify backends are complete.** The Spotify backend is Jerry's own work (hints/reviews only).
- Correction: session 1's work **is committed**, in `2d84d3ae` and `85f66c85` ("handoff before claude"). `HANDOFF_GOOGLE.md` §4/§5 are stale, so treat this file as the current state.

## Session 3 (23 Nov): Android shell + backend test UI
- Jerry asked for the app shell now (this overrides the earlier "Start screen last" ordering, for a test UI only).
- Installed (approved): `expo-router`, `react-native-safe-area-context`, `react-native-screens`, `expo-linking`, `expo-constants`, `expo-dev-client`, `expo-intent-launcher`.
- `package.json`: `main` is now `expo-router/entry`, and there's a new `typecheck` script. `app.json`: `scheme: "spotidrive"`, plus the `expo-router` and `expo-status-bar` plugins. `tsconfig.json`: `@/*` → `src/*`.
- Removed the scaffold `App.tsx` and `index.ts` (`git rm`).
- **New files:**
  - `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`
  - `src/app/(tabs)/index.tsx` (Drive: create trip → open Maps → poll trip + budget)
  - `src/app/(tabs)/spotify.tsx` (playing / search / queue)
  - `src/app/(tabs)/settings.tsx` (base URL + connection check)
  - `src/lib/api.ts`, `src/lib/maps.ts`, `src/lib/settings.tsx`, `src/components/ui.tsx`
  - `.env.example` (`EXPO_PUBLIC_API_URL`)
- **IntentLauncher limitation (read from its Kotlin source):** `packageName` is only used together with `className`, so we can't `setPackage("com.google.android.apps.maps")`. `maps.ts` sends `ACTION_VIEW` + `EXTRA_REFERRER_NAME` only. If Google rejects it, write a local Kotlin module.
- **Spotify from the phone won't authenticate:** tokens live in httpOnly cookies set by the callback on `127.0.0.1` in the PC browser. Expect 400 from the phone. This is Jerry's area; hint only.
- Verified: `tsc --noEmit` clean, `expo export --platform android` bundles, `expo-doctor` 20/20. Lint not run (`expo lint` would install ESLint config; ask first).
- **Native build works (23 Nov).** It's installed on Jerry's Galaxy A52s (`R5CR81ZXDSK`) and the Drive tab renders from Metro. The APK is signed with the personal keystore (SHA-1 `09:0E:FA:…:AB:AF`, confirmed by apksigner).
- **Windows path-length fix:** new plugin `Apps/Android/plugins/withShortCxxDir.js` (in `app.json`). It hooks into `settings.gradle` with `gradle.beforeProject`:
  - Moves every module's CMake staging dir to `%USERPROFILE%\.cxx\spotidrive\<module>`.
  - Pins **SDK CMake 4.1.2** (ninja 1.12.1, long-path aware).
  - Why: with CMake 3.22.1 (ninja 1.10.2), worklets failed at a 260-char directory, and gesture-handler object paths are over 260 chars on their own. Windows `LongPathsEnabled` was already 1.
  - Jerry installed CMake 4.1.2 via Android Studio.
  - Dead ends: `subst X:` (Node realpaths back to `C:` → "different roots" codegen error); setting it from root `build.gradle` ("too late to set buildStagingDirectory").
- Build commands (Git Bash). Set `JAVA_HOME` to Android Studio `jbr` and `ANDROID_HOME`, then:
  - `npx expo prebuild --clean --platform android`
  - `cd android && ./gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a`
  - `adb install -r app/build/outputs/apk/debug/app-debug.apk`
  - `adb reverse tcp:8081 tcp:8081`
  - `npx expo start --dev-client --localhost`
  - (`npx expo run:android --device` should work too, now that the plugin is in place.)
- `Apps/Android/.env.local` (new, gitignored): `EXPO_PUBLIC_API_URL=http://10.0.0.117:3000` (PC Wi-Fi IP).
- **Phone ↔ PC works (23 Nov).** Backend: `npx next dev -H 0.0.0.0 -p 3000` in Apps/Web. The phone's Drive tab got `404 "No trips yet"` from `trip/latest` and `trip/latest/budget` (~215 ms).
  - No new firewall rule was needed. Windows already has two inbound Allow rules for `C:\program files\nodejs\node.exe`, on the **Public** profile, all ports (probably from an earlier "allow access" prompt).
  - The Wi-Fi network is categorised as Public.
  - Hardening option, Jerry's call: make home Wi-Fi Private and narrow the Node rule to Private + LocalSubnet. As things stand, any Node server on any port is reachable on public Wi-Fi.
- **NavConnect verification appears APPROVED (23 Nov).** A trip created from the phone returned `POST /google/api/trip 201`, and then `trip/latest` and `trip/latest/budget` returned 200. Stored as `Apps/Web/data/trips/0883f0d8-….json`. Before approval this was a 403.
- The test trip has a baseline and is now `SUSPENDED`, so Maps launched with the IntentLauncher referrer (no `setPackage`) and Google accepted it. A Kotlin launcher is probably unnecessary. Still to confirm with Jerry: did an app chooser appear?

## Session 4 (26 Nov): server-side trip poller
- Problem: snapshots were only stored when something called `GET /trip/...`. During a drive the app is in the background (timers paused), and GetTrip only returns the current state, so updates were lost.
- **New files:**
  - `Apps/Web/src/app/google/util/pollPolicy.ts`: pure rules.
    - Every 30 s while ENROUTE, 120 s when NEW/SUSPENDED.
    - Stops on ARRIVED/FAILED/CLIENT_ERROR, at token expiry (else created + 12 h), on gRPC NOT_FOUND, or after 20 errors in a row.
    - Exponential backoff, capped at 10 min.
    - Optional `NAVCONNECT_POLL_SECONDS` (active interval; idle = 4×).
  - `Apps/Web/src/app/google/util/poller.ts`: setTimeout loop per trip.
    - State on `globalThis`, so dev hot-reloads don't duplicate timers. In-process: assumes a single server.
    - Logs `[poller] <id8> …`.
  - `Apps/Web/src/instrumentation.ts`: on server start, resumes polling for non-terminal, unexpired trips (not awaited).
  - `Apps/Web/test/pollPolicy.test.mjs`.
- **Changed:**
  - `POST /google/api/trip` starts polling.
  - `GET /google/api/trip/{id}` adds a `polling` status object (null if not polled since server start).
  - `tripStore.ts` gets `listTripIds()`.
  - `trips.ts` uses `TERMINAL_STATES` from pollPolicy.
  - `.env.example` documents `NAVCONNECT_POLL_SECONDS`.
- **Fixed:** `npm run test:google` was broken on Node 24.20 (`node --test test/` no longer takes a directory). It's now `node --test "test/**/*.test.mjs"`.
- Verified:
  - 14/14 tests, `tsc` clean, eslint clean on the google code, `npm run build` OK.
  - Live smoke test on `next dev -p 3007` with a throwaway trip record. On startup it resumed only that trip (the real 23 Nov trip was skipped as expired). One real GetTrip → NOT_FOUND → poller stopped. Throwaway record deleted afterwards.
  - Not yet tested on a real moving trip.
- Note: the poller only runs while `next dev`/`next start` is running on the PC. Keep it running for the whole drive.
- Next: PoC drive. Create trip → Maps → consent → drive → expect `[poller] … ENROUTE Ns left (event #n)` lines and a growing `history`, ending in ARRIVED.

## Session 4b (26 Nov): "Share to SpotiDrive"
- Why: NavConnect only reports trips our backend creates and launches with a token. A navigation started by hand in Maps/Waze can't be detected. Alternatives were discussed with Jerry: reading Maps' notification (fragile; Play restrictions) and accessibility/Android Auto (not viable). Share-to-app chosen.
- **Works (verified on the A52s, 26 Nov):** Google Maps → place → Share → SpotiDrive created trip `9c3dca4c` to a petrol station, reopened Maps navigating, and the poller started.
- **Backend:**
  - `POST /google/api/trip` also accepts `{shared}` (≤2000 chars), and the response now includes `destination` and `resolvedFrom`.
  - Errors: 422 if no place is found, 502 if link resolution fails.
  - New `util/share.ts` (pure). Order: coordinates in a URL (Waze `ll=`, Google `!3d!4d` pin, `@lat,lng`, `q=`/`query=`/`destination=`) > name/address text > URL query/place name > short link.
  - New `util/shareResolve.ts` follows `maps.app.goo.gl` redirects by hand. Every hop must be https and on Google hosts (`isGoogleHost`: anchored google.<com|cc|co.cc|com.cc>), max 5 hops, 8 s timeout.
  - A test caught `google.com.evil.example` passing the first, looser regex. Fixed.
  - `test/share.test.mjs`: 24/24 tests total.
- **App:**
  - Installed `expo-sharing` (approved). Plugin `["expo-sharing", {android: {enabled: true, singleShareMimeTypes: ["text/plain"]}}]`.
  - `package.json` `overrides: {"react-dom": "19.3.0"}`. npm ERESOLVE'd because the optional web-only react-dom@19.3.1 wants react ^19.3.1 while Expo pins 19.3.0.
  - **Don't use `--legacy-peer-deps`:** it silently removed reanimated, worklets and gesture-handler.
  - New `src/app/share.tsx`: Share screen. Sends `{shared}`, clears the payload on success, launches Maps automatically.
  - New `src/app/+native-intent.ts`: `spotidrive://expo-sharing` → `/share` (warm start), with a `__DEV__` log.
  - Root `_layout.tsx` `OpenShareScreen`: checks `useIncomingShare()` and pushes `/share` once per text. Needed because on a **cold start the dev-client launcher swallows the link** (the app opens at `spotidrive:///`) while expo-sharing still holds the payload.
  - Dev build only: a cold-start share first shows the dev launcher; tap the recent server.
  - `.env.local` is now `EXPO_PUBLIC_API_URL=http://127.0.0.1:3000`, used with `adb reverse tcp:3000 tcp:3000` (USB). The PC's Wi-Fi IP changed (10.0.0.117 → 10.187.154.182), which broke the first attempt.
- **Mistake during testing:** an adb test share "zzcold" was accepted as an address (any text ≥3 chars is) and created a real throwaway trip (`7b3f3848`), opening Maps. Its local record was deleted, so the poller stops on its next tick. Use 2-char junk ("zz" → 422) for harmless tests.
- **Bigger issue for real drives:** away from home the phone can't reach a backend running on the PC's LAN. Trip creation has to happen while connected; the poller runs on the PC regardless. The Spotify side during a drive will need the backend reachable (tunnel or hosting). Decide later.

## Session 5 (4 Dec): Spotify error handling, playlists, polish
- Coaching session: Jerry converted `playing`/`queue`/`search` to the new error helper himself (with reviews), and started the playlists route. He ran `next dev` himself for the first time and logged in from the PC browser. At his request Claude wrote the pieces listed below as "(Claude)".
- **Error helper** `spotify/util/respond.ts` (new, Claude): `problem(kind, message?, status?)` with kinds `not_logged_in` 401, `bad_input` 400, `spotify_failed` 502, `nothing_playing` 204 (no body); `fromSpotify(res)` maps Spotify 401 → 401, 429 → 429, else 502, including Spotify's message. Every error body is `{ error, code }`. All routes use guard clauses: input → token → Spotify → `!ok` → success.
- **Playlists** `GET /spotify/api/playlists[?q=]` (new; Jerry started, Claude finished): pages through `/me/playlists` (50/page, cap 20 pages), keeps playlists owned by `/me` or collaborative with >0 tracks (dev mode returns 403 on `/playlists/{id}/items` for merely followed ones), optional case-insensitive name filter. Returns `{ id, name, tracks, image }[]`. Login scopes now include `playlist-read-private playlist-read-collaborative`.
- **Types** `spotify/util/types.ts` (new): `SpotifyUser`, `SpotifyPlaylist`, `SpotifyPage<T>`, `PlaylistSummary`, `SpotifyTrack`, `TrackSummary`, `toTrackSummary()`. Replaced Jerry's `util/SpotifyPlaylist.ts` (removed).
- **Polish (Claude):**
  - Callback: handles `?error=access_denied`, checks `data.ok` before storing cookies (it used to store `undefined`), no longer echoes tokens to the browser (returns `{ loggedIn, scope }`).
  - `state`: `/login` sets an httpOnly `spotify_state` cookie (10 min); the callback requires a match and deletes it.
  - `refresher.ts`: on `invalid_grant` deletes the dead refresh cookie; other refresh failures keep it; returns `undefined` → routes answer 401.
  - `cook.ts`: adds `removeCook()`.
  - `search`: typed (no `any`), returns `duration_ms`, smallest album image or `null`.
  - `queue` is now **POST** (GET → 405). App `api.ts` updated: `queue` uses POST, `SearchHit` has `duration_ms`/`img: string | null`, new `spotify.playlists()` + `PlaylistSummary` type.
- Verified: web + app `tsc` clean, eslint clean on `spotify/**`. Smoke-tested without cookies on Jerry's running `next dev`: login sets `spotify_state` + 307; bad state → 400; denied → 401; queue GET → 405, POST without track → 400, without login → 401; search/playlists without login → 401. **Logged-in paths (search, playlists paging, queue POST) not yet re-checked after the polish**; log in again first (the state cookie is new).
- Session ended with route 2 briefed but not started (Jerry's to write). Next 16 dynamic params: `GET(_req, ctx: RouteContext<"/spotify/api/playlists/[id]">)` then `const { id } = await ctx.params` (see `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`). Nothing from session 5 is committed yet.
- Still to do on the Spotify side: route 2 `GET /spotify/api/playlists/[id]` (tracks via `/playlists/{id}/items`, paging, skip null/local/episodes, use `toTrackSummary`); tokens on the phone (depends on the backend-access decision); budget-fitting design.

## Session 6 (15–19 Dec): Spotify side finished (bar phone testing)
- Session 5 work was committed as `c214829c`. Jerry re-checked all logged-in routes on the PC: all fine.
- **Route 2** `GET /spotify/api/playlists/[id]` (new; Jerry wrote it, Claude added the id regex): validates a 22-char base-62 id → token → pages `/v1/playlists/{id}/items?limit=100` (cap 20 pages) → drops local files, null items and episodes → `TrackSummary[]`. New type `SpotifyPlaylistItem { is_local; item: SpotifyTrack | null | {type:"episode"} }`. Tested: own, collaborative and followed-by-others playlists work; bad id → 400.
- **Finding:** followed playlists by other users ARE readable; Spotify-made playlists return **404**. So `/spotify/api/playlists` now filters `owner.id !== "spotify"` (plus >0 tracks) and no longer calls `/me` (Jerry's change).
- **Logout** `POST /spotify/api/logout` (new, Claude at Jerry's request): deletes the token file and any Spotify cookies, 204. Spotify has no revoke API; the app links to spotify.com/account/apps.
- **`not_found`** kind in `respond.ts` (404, "Not available"); `fromSpotify` maps Spotify 404 to it without Spotify's misleading "Resource not found" text.
- **Tokens moved to the backend** (Claude, explained step by step): new `spotify/util/tokenStore.ts` keeps `{access, refresh, expiresAt}` in `Apps/Web/data/spotify-tokens.json` (gitignored via `Apps/Web/data/`, atomic write via tmp + rename). Callback saves there; `refresher.ts` reads it, refreshes 60 s early, keeps the old refresh token if Spotify doesn't rotate it, clears the file on `invalid_grant`. Login still happens once from the PC browser on 127.0.0.1; the `spotify_state` cookie stays a cookie. Single user: anyone who can reach the backend uses these tokens. `util/currDate.ts` was unused afterwards and deleted (Jerry's OK).
- **App** (`Apps/Android`): `api.ts` gains `playlistTracks`, `logout`, `spotifyWebUrl`, `SPOTIFY_MANAGE_APPS_URL`; Spotify tab rewritten: playlist picker → tracks (count, total length, first 100 listed, queue each), Open-in-Spotify links, Disconnect + Spotify apps page, "provided by Spotify" credit (Spotify logo still needed before any release).
- Verified: web `tsc` + eslint on `spotify/**` clean; app `tsc` clean. App ESLint isn't installed (not added). Later, Jerry tested re-login (token file created), then the phone over adb reverse and over Tailscale on mobile data: playlists, show-all tracks, queue + banner and Now playing all work. Disconnect from the phone not yet confirmed.
- App extras: Now playing parsed into name/artist/album; "Added to queue" toast + tap lock; playlists over 100 tracks get a "Show the other N tracks" button.
- Jerry built and installed the development build on the A52 himself. Jerry committed the work (`1aa93bfa`, `0a7219a0`).

## Session 7 (20 Dec UTC): proof-of-concept drive
Backend + Metro on the PC, A52 on Tailscale over mobile data.
- **With Android Auto connected, the trip never linked.** Trips `7c0bd6bd` and `a16fcafb` stayed `NEW` (no readings over 20 min of polls, no errors). Android also killed and restarted SpotiDrive in the background (Metro showed a second `initial=true` launch), so the app lost the current trip.
- **Phone only (Android Auto disconnected), trip `42505493` linked** (Maps showed the SpotiDrive link). Created 03:26:48Z, first reading 71 s later, `ARRIVED` at 03:45:26Z. 19 stored readings:
  - Google refreshes the estimate about once a minute (plus off-cycle updates at a reroute and at arrival). We poll every 30 s and store only new estimates, so readings sit ~61 s apart; we saw each one 1–29 s after Google made it.
  - Parked for ~8 min first: remaining time sat at 583–620 s while the ETA slid ~9 min later. Then a jump in distance (5556 → 6778 m) as the route was recalculated leaving the car park, then a steady countdown to 0.
  - Drive ≈ 9.5 min against a 607–614 s estimate at departure: accurate. Near the end the estimate ran 1–2 min long (194 s held for a minute at a stop, then 194 → 52 s in one reading); arrival recorded at 28 m out with 0 s left.
  - Not confirmed: the poller's "stopped" log line (the terminal had closed before the review). The trip file's `lastState` is `ARRIVED`, which the poll policy treats as terminal.
- **What this means for budgeting:** plan from `remainingSeconds`, never a fixed ETA (it slides while parked); re-plan on each new reading; expect ~60 s granularity and sudden drops near the end, so keep a small buffer rather than filling to the second.
- Follow-ups: (1) Android Auto: test starting the trip linked on the phone first, then plugging in; if it still breaks, try a native launcher with `setPackage` + `pendingIntent` as in Google's sample. (2) Drive tab now always follows the newest trip (Jerry's decision, 21 Dec): checks `trip/latest` when the tab is shown, on return to the foreground and after creating a trip, and turns auto-refresh on if that trip is live (NEW/ENROUTE/SUSPENDED, under 12 h old). The Settings address isn't saved across restarts, so the default (`EXPO_PUBLIC_API_URL` in `Apps/Android/.env.local`) must be the PC's Tailscale address, not `127.0.0.1`; changed 28 Dec. **Written and type-checked, not yet tested on the phone.** (3) Stale trip files `7c0bd6bd`, `a16fcafb` deleted (Jerry's OK). (4) Shared secret: done, see session 8. (5) Then budgeting design.

- New file `HANDOFF_SOCIALS.md` (21 Dec): plain-language project state for social media work: what can be claimed, naming and Spotify user limits, privacy checks for posts.

## Session 8 (28 Dec): shared secret on the backend
- New `Apps/Web/src/proxy.ts` (Next 16's middleware) checks an `x-app-secret` header on **every** request, Google and Spotify alike. Blocked by default; only `/`, `/favicon.ico`, `/_next/*`, `/spotify/api/login` and `/spotify/api/callback` are open. Missing/wrong secret → 403; `APP_SECRET` not set → 500 (fails closed).
- The value lives in `APP_SECRET` (`Apps/Web/.env.local`) and `EXPO_PUBLIC_APP_SECRET` (`Apps/Android/.env.local`), both gitignored, and must match. The app adds the header in `request()` in `lib/api.ts`. Restart both servers after changing it (Metro with `--clear`).
- Opening API routes in the PC browser now gives 403; use `curl.exe` with the header.
- Limit: `EXPO_PUBLIC_` values are built into the app and can be extracted. Fine for personal use; a public release needs per-user login.
- Verified on a temporary server: no/wrong secret → 403 (including path tricks), login still redirects, right secret → 200 locally and over the Tailscale address. **Not yet tested from the phone.**

### Budgeting, part 1: the song picker (28 Dec)
- **Jerry's decisions:** (1) queue one song at a time, shortly before the current one ends, since Spotify can't remove queued songs; runs on the backend like the trip poller. (2) Shuffle for most of the drive, then fit the last few songs. (3) If it can't land exactly, finish a little **late** (they can wait in the car), not early.
- New `Apps/Web/src/app/drive/util/songPicker.ts`: `pickNext(gapMs, pool, played)` returns the next song or null. Pure logic. Aims to end **on arrival** (`TARGET_LATE_MS = 0`; it was 20 s late, but Google's estimate ran up to ~100 s long near the end of trip `42505493`, so that drive simulated at 1-2 min late; now 38-71 s). Jerry will tune it after more test drives. Counts early as twice as bad, plans up to 3 songs ahead but only commits to the first.
- New `Apps/Web/test/songPicker.test.mjs` (run by `npm run test:google`): simulates 500 random drives per scenario with made-up songs, including the timings of trip `42505493`.

### Budgeting, part 2: the DJ loop and app controls (28 Dec)
- **Jerry's decision:** after the last song, pause only once Google says ARRIVED, at the end of the song then playing. Still driving → Spotify carries on.
- New `drive/util/djSteps.ts`: timing rules with everything external passed in. Picks 15 s before a song ends using a fresh GetTrip; sleeps up to 30 s otherwise (15 s when under 2 min remain); one queue per song; never re-queues after a timeout. No estimate yet → keeps queueing.
- New `drive/util/dj.ts`: the timer, real Spotify/Google wiring, 429 `Retry-After` handling, gives up after 10 errors. In memory only, so **restarting the backend stops it**. Follows the newest trip.
- New `drive/api/music/route.ts`: GET status, POST `{playlistId, name}` start (409 without a live trip), DELETE stop. Logging out of Spotify stops it too.
- New `spotify/util/player.ts` (current song, queue, pause) and `spotify/util/playlistTracks.ts` (moved out of the playlist route, now shared).
- App: "Use for this drive" on a picked playlist (Spotify tab); new `components/DriveMusic.tsx` status + Stop on the Drive tab.
- New `test/djSteps.test.mjs`: whole pretend drives. 56 tests pass; `tsc`, web eslint and `next build` clean; routes checked on a temporary server.
- **Drive log** (Jerry asked, for test drives): new `drive/util/driveLog.ts` writes one JSON-lines file per drive to `Apps/Web/data/drives/` (gitignored). Times and counts only, never song names or ids (Spotify terms), so it is safe to read here. The `finished` line has `lateMs` (our last song’s end minus Google’s own arrival time; negative = early) and `cutShort` (skipped or paused, so it doesn’t count). The Drive tab shows the same result in words. Use it to tune `TARGET_LATE_MS`.
- **Endings to compare on test drives** (Jerry’s idea): the Drive tab has a pick-one list, saved on the PC in `data/drive-ending.json` (`drive/util/endingChoice.ts`, route `PATCH /drive/api/music {ending}`), can be changed mid-drive, and written to the drive log. `pause` = stop after our last song even if still driving (the DJ stays on to measure it); `continue` = never pause; `arrive` = pause once arrived, after the current song (default); `arrive-quick` = same, but cut off a Spotify song that was under 30 s in on arrival. **Once Jerry picks one, delete the others.**
- 28 Dec: Jerry rotated the Spotify client secret; `SPOTIFY_CLIENT_SECRET` updated and accepted by Spotify. A new app secret was generated in both `.env.local` files, so start Metro with `--clear` once.
- **Not tested:** real queueing and pausing (would have changed Jerry's playback), and anything on the phone.
- Known limits: something must already be playing in Spotify; if the music ends just before ARRIVED, one more full song plays before the pause (about a third of simulated drives end a few seconds early when aiming for on arrival); songs already in the user's own queue play first.

## Session 9 (28 Dec): first run of the new build on the phone
- **Android Auto is not supported by Navigation Connect.** Google's overview page (`navigation/connect/overview`) says it "doesn't support web browsers, CarPlay, Android Auto, or Incognito mode". That explains the two unlinked trips of 19 Dec. Start trips with the phone alone. **Untested:** linking on the phone first, then plugging in. Test it parked: watch whether "Last update" keeps moving on the Drive tab.
- **Later (Jerry, 28 Dec): address suggestions** while typing a destination. Places API (New) Autocomplete via the backend, works with the existing OAuth sign-in (needs the API enabled, `X-Goog-User-Project`, maybe a service-usage role). 10,000 free requests a month, then about $2.83 per 1,000. Must show the Google Maps logo or name by the suggestions. `POST /google/api/trip` already accepts `{placeId}`.
- **Maps opened on top of SpotiDrive as one app** (Jerry). Cause: expo-intent-launcher uses `startActivityForResult`, which stacks Maps in our task. `lib/maps.ts` now adds `FLAG_ACTIVITY_NEW_TASK`. JS only, no rebuild. **To confirm on the phone:** two separate apps, and the trip still links. Google's sample also passes `setPackage` and a `pendingIntent` (the return button in Maps); both need a small Kotlin module.
- Trip pane, Create trip, Maps box and Share screen now use plain words instead of raw replies: new `components/TripStatus.tsx` (technical rows behind "Show details"), and `errorText()` covers "can't reach the server".
- **First real queueing (parked, live trip):** the DJ queued five songs in a row by itself.
- **Three ways to use a playlist (Jerry's design):** new screen `app/drive-music.tsx`, opened by "Use for this drive". Shuffle, In order (tap a start; songs are bars, those that fit light up) and Pick songs. The song list on the Spotify tab is gone. `lib/planPreview.ts` works out what lights up; `GET /drive/api/room` gives the time to fill.
- **Favourites (Jerry's design):** starred songs always end the drive, in any mode; shuffled songs fill the time before them. **Never early, up to a minute late is fine.** This replaces "aim for on arrival": `TARGET_LATE_MS` is now 10 s and early counts 4 times worse. It can still miss if Google's estimate changes after the last song is queued. Favourites are chosen per drive and not saved.
- **Glitch between songs (Jerry heard it):** cause not proven. Songs are now queued 40 s before the end instead of 15 s, in case Spotify had already loaded its own next song. The log's `gapMs` measures the silence between songs; compare it on the next run.
- **Bug fixed:** Spotify played one queued song under a different id without `linked_from`, so the DJ didn't know it as its own. `knownUri()` in `djSteps.ts` now also matches on name and length.
- 73 web tests pass. **Confirmed on the phone (Jerry):** the chooser screen works, and no glitches heard since the 40 s change. He wants the screen made less confusing in the final UI pass.
- **Songs overlap by about 12 s** (`gapMs` -11.9 s and -12.6 s, two changes out of two), most likely Spotify's crossfade setting; to confirm with Jerry. It would explain the glitch: queueing 15 s before the end left about 3 s before the fade. The Web API has no crossfade field (docs checked 28 Dec), so the DJ **learns it from the last three song changes** (`overlapOf()` in `djSteps.ts`) and counts each song only up to where the next fades in. This works for any setting and asks the user nothing. The last song is paused before the fade, so its final seconds aren't heard. Before the first song change it assumes no overlap. (The native App Remote SDK does have a `CrossfadeState`, if ever needed.)
- **Known edge:** arriving in the last few seconds of our final song may be noticed too late, so Spotify starts another. The "skip extras" ending cuts it off.

- **App closed on the A52s (28 Dec, about 2:05).** Cause confirmed later: Android's exit records show LOW_MEMORY three times that night, with the app in the background. No JS error in Metro. Metro warned that one update of the song list took 7.4 s, and at the same time Spotify returned 404 to the DJ and Maps suspended the trip, which fits.
- **Made lighter in response:** the song list redraws only bars that changed and draws only what is near the screen; playlist covers no longer load at full size; the Drive tab makes one trip request, not two (`remainingSeconds` is now part of the trip reply); and `lib/usePolling.ts` stops all checks while another app is in front or another tab is showing. Auto-refresh turns off when a trip ends. The app build and 73 tests pass; **not yet run on a phone.**
- **For test drives, try** `npx expo start --dev-client --no-dev --minify`: the same app without the slow development checks, no rebuild needed.

## Session 10 (28 Dec): several users on one server
- **Jerry's decisions:** one server for everyone (not a copy each), invite codes instead of passwords, and SQLite. Aimed at 2-3 testers; Spotify's Personal tier allows five besides the owner. This replaces Session 8's shared secret: `APP_SECRET` and `EXPO_PUBLIC_APP_SECRET` are no longer used.
- **How a phone gets in:** `npm run users -- add Sam` prints a code (works once, 48 h). The join screen swaps it at `POST /account/api/join` for a random key, kept in the phone's secure storage and sent as `Authorization: Bearer`. The database only holds hashes of codes and keys. 20 wrong codes within 15 minutes pause joining for everyone.
- **Database:** `Apps/Web/data/spotidrive.db` (gitignored), using Node's built-in `node:sqlite`. Users own their invites, phone keys, Spotify login, trips and ending; deleting a user deletes all of it, and their drive logs. Tables are in `account/util/db.ts`.
- **Routes** are wrapped in `withUser()`, which hands them the user. `proxy.ts` still blocks everything by default; only `/`, `/favicon.ico`, `/_next/*` and joining are open. An unknown key gets 403 with code `not_signed_in`, which sends the app to the join screen.
- **Trips:** routes go through `ownTripId()`, so "latest" means the user's own, and someone else's id looks like it doesn't exist. The poller needed no change.
- **DJ:** one per user, still in memory, so restarting the server stops everyone's music. Drive logs are now in `data/drives/<user id>/`.
- **Spotify login now starts in the app.** Spotify returns to `spotidrive-login://callback`, `+native-intent.ts` opens `spotify-login.tsx`, and that posts the code to the server. This works over Tailscale, where Spotify allows no plain `http` address. Only the user who started a login can finish it. Tokens are encrypted with `TOKEN_KEY` (`.env.local`); the server won't start without it.
- **Two fixes on the way:** the app and the DJ refreshing an expired login at the same moment could have logged the user out, and disconnecting during a refresh could have brought the login back.
- **Installed:** `expo-secure-store` (native, so the phone needs a rebuild). `@types/node` went from 20 to 24 to match Node.
- **Not carried over:** the old `data/spotify-tokens.json`, `data/drive-ending.json` and `data/trips/*.json` are no longer read. The tokens file is unencrypted: delete it once Spotify is connected in the app.
- **Checked:** 99 web tests (26 new), `tsc`, eslint and `next build`; a real server with two made-up users and a pretend Spotify; the Android bundle builds. **Confirmed on the A52s (Jerry):** joining with a code and the real Spotify login.
- **Spotify account controls (Jerry's idea):** the Spotify tab only offers to connect until that's done; the status and Disconnect are on Settings.
- **After `expo prebuild --clean`,** put `android/local.properties` back (`sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk`), or the build stops with "SDK location not found". If the phone's Wi-Fi drops while the app loads, use `npx expo start --dev-client --localhost` over USB.
- **Before testers:** an always-on server with HTTPS, a release build, an updated privacy policy, and a name that doesn't start with "Spot".

## Session 11 (28 Dec): walking, cycling and transit
- **Jerry's idea:** follow any way of getting around, and keep driving exactly as it was. Driving still uses Navigation Connect, which reports nothing for the other modes. Those use the phone's location plus Google's Routes API (already enabled on the project, same sign-in, no new IAM). A taxi is a "Drive" trip.
- **Flow:** the phone sends its location to `POST /google/api/trip/{id}/location` every 20 s; the server asks Routes for the time left at most every 55 s (15 s in the last three minutes). `DELETE /google/api/trip/{id}` ends a trip. The DJ is unchanged apart from where it reads the time.
- **Transit (`routePlan.ts`):** the arrival comes from the timetable, because Google's total leaves out the wait for the first ride. Each check asks about the same journey again from where it started, to see whether they're on one of its rides. If they are, it keeps to that plan and allows for running late; if not, it plans again from where they are.
- **Google's terms:** route times can't be stored, so they stay in memory and out of the database and the drive logs (`dontStore`). Location needs clear notice and consent. Walking and cycling must show a beta warning (`ModePicker.tsx`).
- **Phone (`tripLocation.ts`):** needs only "While using the app", because sharing starts with the app open and shows a notification. The task is registered in the new `index.js` (now `main` in `package.json`), since Android can wake the app without opening a screen.
- **Changed for everyone:** sharing a place now asks "How are you going?" first, which is one more tap for driving.
- **Installed (Jerry approved):** `expo-location` and `expo-task-manager`. Native, so the phone needs a rebuild.
- **New files:** server `routePlan.ts`, `liveTrip.ts`, `routes.ts`, `routeTrips.ts`, `fix.ts` and the `location` route; app `index.js`, `tripLocation.ts`, `startTrip.ts`, `ModePicker.tsx`; tests `routeTrip.test.mjs`, `routeTripServer.test.mjs`.
- **Known limits:** big places have several entrances, and Google may switch between them, so arriving can take up to a minute to register. A late bus is only noticed once it can no longer make up the time.
- **Cost:** Routes is free for 10,000 checks a month, roughly 160 hours of trips; transit uses up to two checks at a time.
- **Checked:** 123 web tests (24 new, including whole pretend journeys with late, missed and underground buses), `tsc`, eslint, `next build`; a real server with real Google routes in all three modes; the Android app builds. **Not yet run on a phone:** the permission prompts, and location with Maps in front or the screen off.
- **`expo prebuild` removes `android/local.properties` even without `--clean`.** See Session 10 for putting it back.
- **Privacy policy:** renewed and published in Session 12.

## Session 12 (28 Dec): getting ready for beta testers
- **Visible name is "Placeholder" (Jerry):** Spotify's rules don't allow names starting with "Spot". It's set once, as `name` in `app.json`; screens read it from `src/lib/appName.ts`. After changing it, also change `page.tsx`, `layout.tsx` and the policy, then rebuild. Internal names stay as they were on purpose: the package ID (Google's approval), `spotidrive-login://` (Spotify dashboard), the database and the keystore.
- **Privacy policy renewed and published** at the same gist address Google has on file. `docs/privacy-policy.md` is the source; publish with `gh gist edit 7b5df9500b9622496a18a6270af87ac7 --filename privacy.md docs/privacy-policy.md`. It says data is on the developer's own computer and reached through Tailscale, so **update it before moving to a hosting company**. It promises deletion within 5 days of a request (`npm run users -- remove Name --yes`), deletion when the test ends, and telling testers if something goes wrong.
- **Terms of use** are in the app (`Agreement.tsx`, new). Spotify requires them, and the policy, to be shown before joining (Developer Terms V.11 and V.12). Jerry should read them before testers do.
- **Hosting (Jerry):** own machine, made public with Tailscale Funnel. Not switched on yet. The server uses about 150 MB of memory. Without a key, a stranger can only reach the home page and the join form.
- **Other hosts looked at (28 Dec):** Vercel's free plan stops a function after 300 s, so the DJ and trip polling would need rebuilding on Vercel Workflows, and SQLite moving to Postgres; Supabase's free projects pause after a week without use. Render's free plan sleeps and has no disk. Fly.io includes US$5 of usage a month once a card is added, which should cover this server as it is. A Google Cloud e2-micro is about US$3.65 a month for its address. A Chromebook's Linux stops at sign-out and doesn't start by itself.
- **Testers' app:** `gradlew app:assembleRelease` makes a standalone APK (no Metro needed), signed with the same key as the debug app, which is the one registered with Google. It only accepts HTTPS servers. Set `EXPO_PUBLIC_API_URL` to the public address before building it.
- **To look at:** the Spotify login asks for the `streaming` permission, which nothing uses. Spotify says to request only what's needed.

## Session 13 (28 Dec): online, and moving to a spare PC
- **Online:** the server is public through Funnel from Jerry's laptop. Checked from the internet side: valid certificate, and everything but the home page and joining is refused without a key.
- **Moving to a spare Windows 11 PC (Jerry):** the laptop can't stay on. `Apps/Web/scripts/windows-server/` (new) sets one up: copies the server, builds it, signs in to Google, starts it with Windows and turns on Funnel. It's put on a USB stick next to a `server` folder holding `Apps/Web` plus `.env.local`, `secret/details.ts` and a database copy (made with `VACUUM INTO`). Copying, building and restarting after a crash are tested; the Google, Tailscale and start-with-Windows steps are not, until it runs on that PC. The new PC gets its own address, so the app has to be rebuilt with it.
- **Backup plan:** the Acer CP311-3H Chromebook (board juniper) can run Debian through velvet OS, which lists it as tested. It means wiping it.
- **Shared routes fixed:** a shared Google Maps route (`/maps/dir/...`) was read as its start, not its end. Tests use the link format Maps really sends. The laptop's live server doesn't have this fix until it's rebuilt; the USB copy does.
- **Location switched off** now gives a readable message in the app.
- **Tested on the S23 with a pretend walk:** joining, permission prompts, a drive from a shared route, and a walk with Maps in front, the screen off and the phone locked. It kept sharing, registered arriving and stopped sharing. Cycling and transit trips also started, opened Maps, registered arriving and stopped sharing. The transit test jumped straight to the destination, so following a real bus or train is untested. **Not yet tested on a phone:** the DJ during these trips.
- **Fixed from those tests (app):** the first tap after typing a destination only closed the keyboard, so choosing Transit could be ignored and the trip made in the old mode. The keyboard could also cover the button that opens Maps; creating a trip now closes it.
- **Maps opens the place the server chose (server):** the link now carries the place Google matched to a typed name. Maps' public transport ignores it, so a vague name ("University of Calgary") still makes Maps ask which one. This change was made after the USB copy, so the new PC needs it separately.

- **Easier for testers (Jerry approved):** the Drive tab is now the **Trip** tab, in the order you'd do it: create the trip, choose music, open Maps, follow it. `DriveMusic.tsx` became `MusicStep.tsx`, with a button to the playlists; the after-the-last-song choices are behind a button. The Share screen has a Choose music button too. Wording says "trip" rather than "drive". Playlists now load by themselves, come first on the Spotify tab, and open the music screen with one tap. Checked on the A52s up to that screen; starting music from it hasn't been tried since the change.
- **Partly undone (28 Dec, Jerry):** playlists wait for a "Load playlists" button again, and Now playing is back above them. One tap on a playlist still opens the music screen.
- **Maps goes before music again (28 Dec, Jerry):** with music as step 2, a drive had no time left to budget with, because only Maps knows it and only once it's navigating. The music screen couldn't show "X min to fill", "In order" highlighted every song, and the DJ queued without a limit until Maps reported. The song maths itself was fine. Order is now trip, Maps, music, follow. Not yet tried on a real trip.
- **The first song is queued straight away (28 Dec, Jerry):** the DJ only queued in the last 40 s of a song, so skipping the first one early landed on a Spotify song and bypassed the budget. It now queues our first song as soon as there's a trip time and something playing. After that it's back to the last 40 s, so later early skips can still land on a Spotify song. The catch: a queued song can't be taken back if the trip gets shorter.
- **Playlist name box is back (28 Dec, Jerry):** "Name contains (optional)" sits above "Load playlists". Empty loads them all; otherwise only the matches. It replaces the "Find a playlist" box.
- **Very short drives (28 Dec):** the Maps link didn't say "driving", and Maps navigated a nearby place on foot. Navigation Connect only supports driving, and one such trip came back `CLIENT_ERROR`. The link now has `travelmode=driving`.
- **Opening Maps twice (28 Dec):** `expo-intent-launcher` could miss Maps' reply and then refuse every later launch until the app restarted, so trips were created but Maps never opened. Replaced with our own small module, `Apps/Android/modules/open-maps`, which doesn't wait for a reply and always opens Google Maps.
- **Sharing from Maps (28 Dec):** the place page and the directions page (before Start) both work. "Share trip progress" can't, because its text never says where you're going, so the server now answers "share the place instead". That check only knows the English text.
- **One trip at a time in Maps (28 Dec):** if Maps is already navigating, it comes to the front but ignores a new trip and keeps the old route. End the old navigation first. The app doesn't warn about this yet.
- **Checked on both phones (28 Dec):** Maps opened four times in a row, and the trip-progress message appeared. On the S23, a very short drive now starts in driving mode and its time reaches the server. Starting music and the early first song then worked on the first real drive (Session 14).

## Session 14 (28–29 Dec): first real drive, and a clearer app
- **First real drive (28 Dec):** four songs queued, no errors, and our last song ended 22 s before Maps registered the arrival. Maps had expected the arrival about a minute early until the end, so one drive isn't a reason to change the timing.
- **The music didn't stop on that drive (Jerry, 29 Dec):** with the `arrive` ending, Spotify went on to the playlist from its start. The log has no "paused" line: at the first check after arriving, Spotify reported that nothing was playing, and `step` in `djSteps.ts` then finishes for good. A simulated drive with a long enough false "not playing" does the same. Why Spotify reported that isn't known, as those checks weren't logged.
  - **Fix:** after arriving in silence, the DJ keeps checking for two minutes (`MAKE_SURE_MS`). If music plays, it lets that song finish, then pauses. The catch: something the user starts themselves in that time also stops after one song. A new trip in that time ends the old session.
  - **New log lines:** "not playing" (nothing, or paused) and "playing again", to show what Spotify reports on the next drive.
  - **Checked:** in 2,000 random simulated drives, 70% with a false silence around arriving, the old rules left the music playing in 1,070 and the new ones in none.
  - **Still so:** if one of Spotify's own songs is on when you arrive, it plays to its end before the pause. Jerry chose this over cutting it off.
- **Still playing on arrival (29 Dec, Jerry):** the aim is now that one of our songs is always on when you arrive, and it may end late.
  - Chosen songs and favourites play if they start at least 5 s before arriving, however late they end. They used to be skipped if they'd end over a minute late. "In order" now follows the playlist all the way. Chosen songs still make way when the last favourite couldn't start in time.
  - Shuffled songs are picked to end about 30 s after arriving (was 10 s).
  - If the song on now has 15 s left and we're still not there, another is queued, even if Maps says 0 min (`LAST_CALL_MS`). Later than that was too late, and sooner often left an unplayed song in Spotify's queue. Queueing at 15 s may bring back the glitch heard on 28 Dec: listen for it.
  - **Favourites in every mode (checked in simulation):** always last and in the order starred. With accurate times one is on at arrival in 99-100% of drives; with wrong times 78% (shuffle), 83% (picked) and 96% (in order). "In order" may skip one song just before them, if it's too long to fit.
  - The app's preview (`planPreview.ts`) follows the same rule, and has its own tests now. The app has to be rebuilt for it.
  - **Checked:** 1,500 simulated drives for each way of choosing songs. One of Spotify's own was on at arrival in 34-48% before and none now. The music stops about 1.5-2 min after arriving on average, 5 min at most.
- **One step at a time (28 Dec, Jerry approved from a mockup):** the app is now one trip screen that shows only the current step: where to, music, what happens on arrival, then the trip. Design: `docs/superpowers/specs/2026-12-28-step-by-step-trip-design.md`. `lib/tripStep.ts` works out the step from the server's answers. The Spotify tab, `MusicStep.tsx` and the bottom tabs are gone: Settings opens from a button at the top right.
- **"Add a song" (29 Dec, Jerry):** search and queue moved to its own screen, `app/add-song.tsx`, opened while the music is running. The DJ used to queue its own song on top of an added one, which made the music run minutes late and left songs in the queue. `/spotify/api/queue` now tells it (`songAdded` in `dj.ts`), and it queues nothing until the added song is playing. Songs added in Spotify itself still aren't seen.
- **Checked (29 Dec):** the new screens on an emulator with a pretend server, including losing the server, restarting mid-trip, sharing a place and a walk. Then on the S23 with real Spotify: starting the music, searching and adding a song, with playback paused.
- **Two endings (28 Dec, Jerry):** `arrive` ("Finish the song, then stop", the default) and `continue` ("Keep the music going"), asked just before the music starts. `pause` and `arrive-quick` are deleted; a saved one becomes `arrive`.

## Session 15 (29 Dec): themes
All five stages of `docs/superpowers/specs/2026-12-29-themes-design.md` are built.

- **Two themes, Road and Tape**, chosen in Settings and saved on the phone under its own key, so signing out doesn't reset them. "Dark at night" follows the phone.
- **How colours work:** `useStyles()` for the shared styles, `useTheme()` for a colour, `themedStyles()` for a file's own styles. Colours are named by job (`sheet`, `chosen`), and tests check that they're readable and that no screen names a real colour.
- **The picture shows the trip.** `songStretches.ts` turns the time left into stretches: the song on now, the next one, music still being chosen, then the favourites. Road paints them along the road and Tape lists them on the card. The car is always in the middle of the road.
- **Each way to travel has its own avatar in Road** (`Traveller.tsx`): a car, a bus for Transit, a stick man for Walk and a bike for Cycle. It changes as soon as a way is tapped, and moves while music plays. Tape has nobody on the road.
- **Labels on the road** take the closest free place to their own stretch, and are left out if there's no room (`placeLabels`).
- **Movement** only runs while music plays, and not at all if the phone reduces motion.
- **The extra trip controls** (ending, distance, change the music, end the trip, settings) are on a sheet behind the song panel.

**Jerry's decisions (29 Dec)**
- "Stop music" and "Stop now" also pause Spotify.
- Playlists still load only when "Load playlists" is pressed.
- "Keep playing" after arriving counts for that trip only, as designed.

**Server:** `/drive/api/music` also sends `nextMs` and `favouritesLeft`. PATCH takes `justThisTrip`. DELETE pauses Spotify and says so in `paused`.

**Also fixed:** a place shared while the app was closed opened the share screen twice, so Back seemed to do nothing.

**Packages:** `react-native-svg`, `expo-font`, `@expo-google-fonts/lexend`, `archivo` and `kalam`, plus the file `ArchivoExpanded-Black.ttf`. The fonts are built into the app, so the phones need a new build.

**New files** (in `Apps/Android` unless it says otherwise)
- `src/theme/`: `themes.ts`, `theme.tsx`
- `src/pictures/`: `Picture.tsx`, `RoadPicture.tsx`, `TapePicture.tsx`, `Traveller.tsx`, `ThemeCard.tsx`, `Icon.tsx`, `roadShape.ts`, `motion.ts`
- `src/components/Layout.tsx`
- `src/lib/`: `songStretches.ts`, `tripWords.ts`, `usePlaying.ts`
- `assets/fonts/`: `ArchivoExpanded-Black.ttf` and its licence
- `Apps/Web/test/`: `themes.test.mjs`, `tripPicture.test.mjs`, `tripWords.test.mjs`
- `docs/`: the design, its pictures, and `superpowers/plans/2026-12-29-theme-support.md` (stage 1's plan)
- Deleted: `src/components/TripStatus.tsx`. Its content is in `Going.tsx` and `tripWords.ts`.

**Checked on the S23** with a separate test copy and a pretend server, since removed: the main screens in both themes, day and night; a 360-wide screen; text at 1.5 times; long names; no connection; restarting mid-trip; changing theme mid-trip. The A52s wasn't used.

**Watch out:** `expo prebuild` empties `android/`, including the last built app in `android/app/build/outputs/`. Copy that out first.

## Session 16 (29 Dec): feedback from testers
Design and build steps: `docs/superpowers/specs/2026-12-29-feedback-design.md`.

- **What it is (Jerry chose the server over email):** a Feedback row in Settings with one box. It sends the message, the app version and the phone model to `POST /account/api/feedback`. The server adds the time and works out who it is from the phone's key.
- **Reading it:** on the server, in `Apps/Web`: `npm run users -- feedback`, or `npm run users -- feedback Sam` for one person. Newest first. `remove` deletes that person's feedback too.
- **If it can't be sent,** the text stays in the box and the app shows the policy's contact address.
- **App version:** it comes from `version` in `app.json`, which is still 1.0.0. Raise it with each app given to testers, or every message will say 1.0.0.
- **Privacy policy:** updated in the repo and published in the gist (29 Dec). **Anyone who has already joined has to be told before the box goes live.**
- **Live since 29 Dec** on the server and the S23. The A52s still has the old app, which has no Feedback row.
- **The keyboard covered the box (fixed in `Layout.tsx`):** Android draws the app behind the keyboard, so the page never made room and Send could not be reached. `SheetScreen` now does, on every screen that uses it. Checked in Settings on the S23, but not on the others (Add a song, joining). `PictureScreen`, which the trip screen uses, was not changed.
- **Checked:** 188 tests, and real requests to a throwaway copy of the server: a good message, a blank one, one too long, broken data and no key.
- **Settings button (Jerry):** added to "Pick a playlist" and "Over to Maps", which had none, so a tester stuck there could not reach Feedback. Built, but not yet installed or seen on a phone: the S23 has the build from just before.
- **README** now calls the app Placeholder.
- **New files:** `Apps/Web/src/app/account/util/feedback.ts`, `Apps/Web/src/app/account/api/feedback/route.ts`, `Apps/Web/test/feedback.test.mjs` and the design.

## Session 17 (31 Dec): last fixes before testers
Done from the claude.ai project, not Claude Code.

- **"Can't reach the server"** no longer mentions Tailscale (`errorText()` in `api.ts`). The join screen also shows the address it tried (`join` in `settings.tsx`).
- **Android Auto warning** (`ModeNotes` in `ModePicker.tsx`): shown under Drive on the first screen, and when sharing a place.
- **Release app rebuilt with the server's public address.** The 29 Dec build suggested the PC's private Tailscale address on the join screen, over plain `http`, which testers can't reach.
- **For every build given to testers,** set the address for that build only; it wins over `.env.local`:
  - `$env:EXPO_PUBLIC_API_URL = "https://<the server's public address>"`
  - then, in `android/`: `./gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`
- **Checked:** 188 tests, `tsc`, the address and new messages inside the built app, its signing key, and that the server answers from the public internet and refuses requests without a key. **Not yet installed or seen on a phone.**
- **Still to do before inviting testers:** a real drive with this build, to see the music stop after arriving.

## Decisions (confirmed by Jerry, 23 Nov)
- **The repo is public (28 Dec):** Jerry wants it for his portfolio. Never put real addresses, destinations or trip details in notes, tests or commits. Two addresses were scrubbed from the `dev-main` history before merging, so its commit ids from 26 Nov onwards changed.
- **Who writes the code (28 Dec):** Claude, across the whole app. Jerry directs: he approves major decisions, gets the code explained, and has the first try at fixing anything that breaks. Replaces the hints-only rule for the Spotify code.
- Android package: **`com.jererigg.spotidrive`**
- Expo app: new, scaffolded in `Apps/Android`
- ETA storage: the `trips` table in `Apps/Web/data/spotidrive.db` since 28 Dec (before that, one JSON file per trip)
- Token Creator on the service account: granted
- Spotify secret: untracked, moved to `.env.local`
- Verification form: Jerry fills it, Claude reviews before submit
- **App ID (4 Dec):** keep `com.jererigg.spotidrive`. The old `com.jerryrig.spottydrive` from earlier notes isn't used anywhere.
- **Maps launch (4 Dec):** no app chooser appeared; the IntentLauncher went straight into Google Maps. No Kotlin launcher needed.
- **Backend access (19 Dec):** Tailscale for now (private network between Jerry's phone and PC; PC stays the server). Proper hosting (database, per-user Spotify login, scheduled ETA polling) only when other people will use the app. Nothing installed yet.
- Still open: Android build route. Local `npx expo run:android` is viable: Android Studio, the SDK at `%LOCALAPPDATA%\Android\Sdk`, adb and Java are installed, and there's no EAS CLI. Recommend local; confirm with Jerry.

## Done
- **Google Cloud:**
  - `user:jererigg@gmail.com` has `roles/iam.serviceAccountTokenCreator` on `navigationconnect@sptidrive.iam.gserviceaccount.com`.
  - Jerry ran the ADC impersonation login. `%APPDATA%\gcloud\application_default_credentials.json` is type `impersonated_service_account`. No key file exists.
- **Secret clean-up:**
  - `Apps/Web/secret/details.ts` now reads `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` / `SPOTIFY_REDIRECT_URI` from env. Its exports are unchanged, so the Spotify code was untouched.
  - The file was removed from the index with `git rm --cached` (staged, **not committed**). Values live in `Apps/Web/.env.local`; the template is `Apps/Web/.env.example`.
  - No history rewrite. The old secret is still in old commits, but **Jerry rotated the Spotify client secret on 23 Nov**, so that value is dead. The new one is only in `.env.local`.
  - Redirect URI fixed 23 Nov: dashboard, `.env.local` and `.env.example` all use `http://127.0.0.1:3000/spotify/api/callback`. Jerry confirmed login reaches the callback route.
- **Backend** (`Apps/Web/src/app/google/`), polling via GetTrip (no Pub/Sub):
  - `POST /google/api/trip` takes `{destination}` or `{placeId}` (exactly one). It calls CreateTrip with `androidAppId` and the default config (Pro SKU; no high-frequency/route reporting flags). Returns `201 {tripId, launchUrl, tokenExpiresAt}`.
  - `GET /google/api/trip/{id|latest}` calls GetTrip and appends a snapshot if Google reported something new (deduped on `updateTime`). Returns `{baseline, latest, history, state}`. The token/launchUrl is never returned here. Terminal states (ARRIVED/FAILED/CLIENT_ERROR) are served from the store without calling Google.
  - `GET /google/api/trip/{id|latest}/budget` returns `{remainingSeconds (adjusted for time since the reading), reportedRemainingSeconds, observedAt, etaAt, baselineSeconds}`, or `202` while there's no ETA yet. **This is the hook for the Spotify side.**
  - Error mapping: 400 bad input, 401 no ADC, 403 permission/not registered, 404 unknown, 409 exists, 429 quota, 503 unavailable, 502 other upstream, 500 missing config.
  - Trip IDs are UUIDv4, validated before use as file names (no path traversal).
  - ETA = time of reading + `execution.remainingDuration`. The proto has no explicit ETA field.
- **Tests:** `npm run test:google` passes (7/7, Node 24 type stripping). `npx tsc --noEmit` is clean. `npm run build` succeeds. Smoke-tested on `next dev -p 3005`:
  - 400/404 paths are correct.
  - POST was 401 before the ADC login and is now 403 (not registered).
- **Expo app:** scaffolded with `create-expo-app` (SDK 58, `blank-typescript`) into `Apps/Android`, keeping Jerry's `test.txt`. **Not customised and `npm install` not run yet.**

## Next steps from session 1 (all done, kept for reference)
_The current ones are in "Where things stand" at the top._

1. Help Jerry with the registration form (see blocker above). Work out the SHA-1 first if needed.
2. Expo app (can be done while waiting for approval):
   - set `expo.android.package = "com.jererigg.spotidrive"` in `app.json`
   - run `npm install`, then `npx expo install expo-dev-client expo-intent-launcher`
   - **Read the SDK 58 docs first** (`Apps/Android/AGENTS.md` says APIs change each SDK). The lookup of `https://docs.expo.dev/versions/v58.0.0/sdk/intent-launcher/` was interrupted and never completed.
   - Launch: `ACTION_VIEW` on `launchUrl` with extra `android.intent.extra.REFERRER_NAME = "android-app://com.jererigg.spotidrive"` and package `com.google.android.apps.maps`. Google's sample also passes a `"pendingIntent"` extra for the return button. If IntentLauncher can't set the package or extras correctly, write a small Expo native module in Kotlin.
   - Screen: destination input → Start → POST the trip → launch Maps → poll `/google/api/trip/{id}` and show the baseline and live ETA.
   - Must be a **development build, not Expo Go** (otherwise the referrer would be Expo Go's package).
3. Phone ↔ PC networking:
   - run `next dev -H 0.0.0.0` and point the app at the PC's LAN IP
   - a Windows Firewall rule for Node is needed (ask first)
   - Don't break Spotify's `127.0.0.1` redirect.
   - The Google endpoints have no auth. Acceptable for a LAN proof of concept, but note it.
4. After approval: proof-of-concept drive. Create a trip, launch Maps, accept consent, drive, and confirm at least one ETA update is stored.
5. Commit only when Jerry asks (branch `dev-main` then, `dev-serious` now). _(Stale: sessions 3, 4 and 4b are committed and pushed as `37023bed`, `aa834dcd`, `7114159c`; checked 4 Dec. See `NEXT_SESSION.md` for the current plan.)_

## Navigation Connect facts confirmed this session (docs, 23 Nov)
- CreateTrip: `POST v1/projects/{project}/trips?tripId=<uuid>`, body `{ androidAppId, config }`. No destination field: the destination goes only in the launch URL.
- The trip token expires after **12 h** (`authToken.expireTime`). Updates arrive every ~60 s by default.
- One destination only, driving only, no custom origin.
- Node client: `NavConnectServiceClient` from `@google-cloud/navconnect` with `createTrip({parent, tripId, trip})` and `getTrip({name})`. Path template `projects/{project}/trips/{trip}`. The returned `name` uses the project **number**, so store and reuse `trip.name` and don't rebuild it.

## Files added/changed in session 1
- **Changed:**
  - `.gitignore`: adds `!.env.example`, `Apps/Web/data/`, `Apps/Web/secret/details.ts`
  - `Apps/Web/package.json`: `test:google` script
  - `Apps/Web/secret/details.ts`: env-based, now untracked
- **New (repo root):** `PROGRESS.md` (this file)
- **New (web):**
  - `Apps/Web/.env.example`
  - `Apps/Web/.env.local` (gitignored)
  - `Apps/Web/test/eta.test.mjs`
  - `Apps/Web/src/app/google/util/eta.ts`, `navconnect.ts`, `tripStore.ts`, `trips.ts`
  - `Apps/Web/src/app/google/api/trip/route.ts`, `trip/[id]/route.ts`, `trip/[id]/budget/route.ts`
- **New (android), unmodified Expo scaffold:**
  - `App.tsx`, `index.ts`, `app.json`, `package.json`, `tsconfig.json`
  - `.gitignore`, `AGENTS.md`, `.claude/settings.json`
  - `assets/*.png`
- **Auto-generated:** `Apps/Web/AGENTS.md` (written by `next dev` the first time the dev server ran)

## Errors hit and fixes
- `.gitignore` pattern `secret/details.ts` is anchored to the repo root, so it didn't match `Apps/Web/...`. Added the full path.
- PowerShell 5.1 `Set-Content -Encoding utf8` writes a BOM, which broke `package.json` parsing in Turbopack. Write with `[IO.File]::WriteAllText(path, text, (New-Object System.Text.UTF8Encoding($false)))`, and delete `Apps/Web/.next` if the error persists from cache.
- A dev server left running from an earlier session had cached the missing-ADC failure and kept returning 401 after login. Restart the dev server after changing ADC. (The server was stopped at the end of session 1, so nothing is running.)
- PowerShell mangles inline JSON passed to `curl.exe`. Write the body to a file in the scratchpad and use `--data-binary "@file"`.
- When printing a `POST /google/api/trip` response, redact `action_token=...` (it's a bearer token for the trip).
- Claude-in-Chrome doesn't work with Vivaldi (the tab group vanishes).
