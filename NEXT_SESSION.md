# Next session: Spotidrive (from session 5 onwards)

_Prepared 4 Dec 2026 for Claude Code. Repo: `C:\Coding\SANDBOX\spotidrive` (remote `github.com/jererigg-it/spotidrive`, **public**: never write real addresses or trip details in any file). Branch: `dev-main`._

## 1. Read first
- **`PROGRESS.md`** is the running log and the source of detail (build commands, env vars, past errors and fixes). Read it in full.
- **`HANDOFF_GOOGLE.md`** is the original brief. Its sections 4 and 5 are stale; its working rules are not.
- This file only says where things stand today and what to do next.

## 2. Working rules (unchanged)
- British English. Jerry makes typos; infer meaning.
- Windows + PowerShell; use `curl.exe`. Write JSON bodies to a file and use `--data-binary "@file"`.
- **Ask before** installing anything, destructive git or cloud operations, IAM changes, paying for or submitting anything to Google, and opening firewall ports or exposing the PC to the internet.
- **Never** print, paste or commit secrets, tokens or key files (`.env.local`, `Apps/Web/secret/`, `Apps/Web/TokenInfo.txt`, `*.keystore`). Redact `action_token=...` in any output.
- **Claude may write any code, Spotify side included (Jerry, 28 Dec).** Get his approval before major decisions, explain the code as you go, and let him try fixing breakages first.
- Tell Jerry about every new file you create, as you go and in your summary.
- Commit only when Jerry asks.
- **Update `PROGRESS.md` at the end of every session** (add a "Session N" section; keep "Next steps" current).

## 3. Where things stand (checked 4 Dec)
- **Git:** sessions 3, 4 and 4b **are already committed and pushed**: `37023bed` (Expo shell), `aa834dcd` (poller), `7114159c` (Share to SpotiDrive). `git status` is clean and `dev-main` matches `origin/dev-main`. The "Nothing from this session is committed" line in `PROGRESS.md` → "Next steps" is out of date; correct it.
- **Google half: built.** `POST /google/api/trip` (`{destination}`, `{placeId}` or `{shared}`), `GET /google/api/trip/{id|latest}`, `GET /google/api/trip/{id|latest}/budget` (the hook for Spotify). NavConnect verification is approved (trips return 201).
- **Server-side poller:** 30 s while ENROUTE, unit-tested (24/24 tests), **never tested on a real moving trip**.
- **Android app:** Expo SDK 58 dev build on Jerry's Galaxy A52s, package `com.jererigg.spotidrive`, personal debug keystore. Drive / Spotify / Settings tabs, plus Share-to-SpotiDrive from Google Maps (works).
- **Spotify half (Jerry's):** login, callback, playing, search, queue, refresh. Tokens live in httpOnly cookies set on `127.0.0.1` in the PC browser.
- **Known gaps:** backend only runs on the PC's LAN; Google endpoints have no auth; release build uses the debug key; phone can't call Spotify routes; no playlist budget-fitting yet.

## 4. Unresolved: which app ID?
Older notes (from Jerry's earlier ChatGPT project) say **`com.jerryrig.spottydrive`**. The repo, `app.json`, `.env.example` and the **approved NavConnect verification** all use **`com.jererigg.spotidrive`**.
- Ask Jerry at the start of the session whether the old ID is used anywhere (another app, a store listing, Spotify dashboard, a Firebase project).
- Recommendation: keep `com.jererigg.spotidrive`. Changing it would mean re-verifying with Google, and the package ID is effectively permanent once published.
- Don't change either ID without Jerry's go-ahead. Record the answer in `PROGRESS.md` → Decisions.

## 5. Next steps (in order)

### 5.1 Git housekeeping (quick)
- Run `git status` and `git log origin/dev-main..dev-main`. Expected: clean, nothing to push.
- If anything is uncommitted, show Jerry the list and commit only what he approves, grouped as before (one commit per feature). Double-check nothing from section 2's secret list is staged.

### 5.2 Proof-of-concept drive (poller test)
Goal: one real trip whose `history` grows with ENROUTE updates and ends in `ARRIVED`.
1. Before leaving: start the backend on the PC (`npx next dev -H 0.0.0.0 -p 3000` in `Apps/Web`) and **leave it running for the whole drive**. Confirm the startup log and that `npm run test:google` passes.
2. Create the trip while the phone can reach the PC (USB with `adb reverse tcp:3000 tcp:3000`, or home Wi-Fi with the current LAN IP). Either the Drive tab or Share from Maps.
3. Accept the Maps consent prompt; precise location on.
4. Drive a short route (10–15 min is plenty). The poller runs on the PC, so the phone doesn't need to reach it during the drive.
5. Afterwards check:
   - `[poller] <id8> … ENROUTE Ns left (event #n)` lines roughly every 30 s;
   - `Apps/Web/data/trips/<id>.json`: immutable baseline, growing `history`, final state `ARRIVED`, poller stopped;
   - `/budget` falls towards 0 and returns 0 after ARRIVED.
6. Write up what happened in `PROGRESS.md`, including Google's real update cadence (docs say ~60 s) and anything odd (SUSPENDED gaps, duplicates, errors/backoff).
- Also confirm with Jerry whether an app chooser appeared when Maps launched (still open from session 3).
- Throwaway test shares: use 2-char junk ("zz" → 422). Anything ≥3 chars creates a real trip.

### 5.3 Reaching the backend away from home (decision for Jerry)
The phone needs the backend during a drive for the Spotify side. Lay out the options, recommend one, and **ask before installing or exposing anything**:
- **Tunnel to the PC** (e.g. Cloudflare Tunnel, Tailscale Funnel/Tailscale, ngrok): least change, keeps ADC impersonation and the JSON trip store, but the PC must stay on. Tailscale (private, no public URL) is the safest fit for a single user.
- **Hosting** (e.g. Vercel, Cloud Run): always on, but needs a service-account credential strategy (no key files: use workload identity where possible), a real database instead of `data/trips/*.json`, and the in-process poller won't survive serverless; it would need a scheduler/cron or a long-running host.
- Whatever is chosen, **add auth to the Google endpoints** before they're reachable from the internet (a shared secret header from the app is enough for the PoC), and check the Spotify redirect URI still works.

### 5.4 Spotify tokens on the phone (done 19 Dec)
Problem: tokens sit in httpOnly cookies in the PC browser, so phone calls to `/spotify/api/*` get no token (400).
Hints to give, not code:
- The phone has its own cookie jar; it never sees the PC browser's cookies.
- Options to discuss: store tokens server-side (file/DB keyed to a user) instead of cookies, since it's one user; or run the login flow on the phone (Spotify needs a redirect URI the phone can reach, e.g. the tunnel URL or an app scheme with PKCE).
- Spotify only allows loopback IPs or HTTPS redirect URIs, so the choice in 5.3 affects this.
- Let Jerry pick and write it; review his code afterwards.

### 5.5 Design the playlist budget-fitting (agree the design with Jerry, Claude implements)
Input: `remainingSeconds` from `/google/api/trip/latest/budget`. Output: tracks queued so music ends near arrival.
Points to design together (Jerry approves before any code):
- Candidate pool: search results (dev-mode limit 10 per call), the user's saved tracks or a chosen playlist. Recommendations API is likely unavailable for new apps.
- Fitting: a subset-sum / knapsack style problem on `duration_ms`; a greedy approach is probably fine to start. Decide the tolerance (e.g. finish within ±60 s of arrival).
- Re-fitting: the ETA changes during the drive. Decide when to re-plan (every update, or only when drift exceeds a threshold) and that already-queued tracks can't be un-queued via the API.
- Account for the currently playing track's remaining time.
- Where the logic lives (its own route under `spotify/api`, Jerry's) and how the app triggers it.
Capture the agreed design in `PROGRESS.md` (or a `docs/` note, after telling Jerry).

## 6. Smaller open items (don't start unless asked)
- Real release keystore before any store release.
- Home Wi-Fi is categorised as Public and Node is allowed on all ports there; hardening is Jerry's call.
- Sync `docs/privacy-policy.md` from the published gist (the gist is the source of truth).
- Spotify polish list (Jerry's): error statuses, state cookie validation, refresh-token expiry.

## 7. End of session
- Update `PROGRESS.md`: new "Session N" section, corrected "Next steps", new files listed, decisions recorded.
- Give Jerry a short summary: what was done, what was verified, new files, what's next.
