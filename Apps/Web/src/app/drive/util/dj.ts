// The drive DJ: runs on the PC and queues songs so the music ends on arrival.
// The rules are in djSteps.ts and the song choice in songPicker.ts; this file
// connects them to Spotify and Google and keeps the timer going.
//
// One DJ at a time, held in memory only (no Spotify data is saved to disk), so
// restarting the server stops it. State lives on globalThis so dev hot-reloads
// don't start a second one.
import { pollDeadline } from "@/app/google/util/pollPolicy";
import { remainingNow } from "@/app/google/util/eta";
import { latestTripId, readRecord } from "@/app/google/util/tripStore";
import { refreshTrip } from "@/app/google/util/trips";
import { addToQueue, currentSong, pausePlayback, SpotifyError } from "@/app/spotify/util/player";
import { describeEnding, endingOf, newState, step } from "./djSteps";
import type { Deps, DjSong, DjState, Drive, Ending } from "./djSteps";
import { newLog, type DriveLog } from "./driveLog";
import { pickNext } from "./songPicker";

const MAX_ERRORS = 10;
const MAX_RATE_LIMITS = 5; // Spotify's advice: three to five attempts

type Session = {
  playlist: string;
  state: DjState;
  log: DriveLog;
  timer: ReturnType<typeof setTimeout> | null;
  errors: number;
  rateLimits: number;
  lastError: string | null;
  stoppedReason: string | null;
};

const g = globalThis as typeof globalThis & { __spotidriveDj?: Session };

const deps: Omit<Deps, "log"> = {
  playing: currentSong,
  drive: currentDrive,
  queue: addToQueue,
  pause: pausePlayback,
  pick: (gapMs, pool, played) => pickNext(gapMs, pool, played),
  now: () => Date.now(),
};

/** The newest trip, or null if there's none worth following. */
export async function currentDrive(fresh: boolean): Promise<Drive> {
  const id = await latestTripId();
  if (!id) return null;
  // If Google can't be reached, the last stored reading is still useful.
  const rec = fresh ? await refreshTrip(id).catch(() => readRecord(id)) : await readRecord(id);
  if (!rec) return null;
  if (rec.lastState === "ARRIVED") {
    // Google's own time for it: we may only find out up to 30 s later.
    const last = rec.events.at(-1);
    const at = last?.state === "ARRIVED" ? Date.parse(last.googleUpdatedAt ?? last.observedAt) : NaN;
    return { arrived: true, remainingMs: 0, arrivedAt: at || undefined, tripId: id };
  }
  if (rec.lastState === "FAILED" || rec.lastState === "CLIENT_ERROR") return null;
  if (Date.now() >= pollDeadline(rec.createdAt, rec.tokenExpiresAt)) return null;

  const latest = rec.events.at(-1);
  if (!latest) return { arrived: false, remainingMs: null, tripId: id };
  // While suspended nothing is counting down, so don't take time off.
  const seconds =
    rec.lastState === "SUSPENDED" ? latest.remainingSeconds : remainingNow(latest, new Date());
  return { arrived: false, remainingMs: seconds * 1000, tripId: id };
}

export function startDj(
  playlist: string,
  pool: DjSong[],
  ending: Ending,
  tripId?: string,
): void {
  const before = g.__spotidriveDj;
  stopDj("Replaced");
  const session: Session = {
    playlist,
    state: newState(pool, before?.state, ending),
    log: newLog(),
    timer: null,
    errors: 0,
    rateLimits: 0,
    lastError: null,
    stoppedReason: null,
  };
  g.__spotidriveDj = session;
  session.log({ kind: "started", tripId, songs: pool.length, ending });
  console.log(`[dj] started with ${pool.length} songs`);
  schedule(session, 0);
}

export function stopDj(reason = "Stopped"): void {
  const session = g.__spotidriveDj;
  if (session) finish(session, reason);
}

/** Switches ending on a drive that's already running. */
export function setDjEnding(ending: Ending): void {
  const session = g.__spotidriveDj;
  if (!session || session.stoppedReason || session.state.ending === ending) return;
  session.state.ending = ending;
  session.log({ kind: "ending changed", ending });
}

/** What the app shows. */
export function djStatus() {
  const s = g.__spotidriveDj;
  if (!s) return { active: false as const };
  return {
    active: !s.stoppedReason,
    playlist: s.playlist,
    note: s.stoppedReason ?? s.state.note,
    next: s.stoppedReason ? null : (s.state.next?.name ?? null),
    songsQueued: s.state.songsQueued,
    lastError: s.lastError,
    /** e.g. "The music ended 20 s after you arrived"; null until it's over. */
    result: s.stoppedReason ? describeEnding(s.state) : null,
  };
}

function finish(session: Session, reason: string) {
  if (session.stoppedReason) return;
  if (session.timer) clearTimeout(session.timer);
  session.timer = null;
  session.stoppedReason = reason;
  session.state.pool = []; // don't hold on to Spotify data once finished
  session.log({ kind: "finished", reason, songsQueued: session.state.songsQueued, ending: session.state.ending, ...endingOf(session.state) });
  console.log(`[dj] ${reason} (${session.state.songsQueued} songs queued)`);
  const ending = describeEnding(session.state);
  if (ending) console.log(`[dj] ${ending}`);
}

function schedule(session: Session, waitMs: number) {
  if (session.stoppedReason) return;
  session.timer = setTimeout(() => void tick(session), waitMs);
}

async function tick(session: Session) {
  const { state } = session;
  const queuedBefore = state.songsQueued;
  try {
    const result = await step(state, { ...deps, log: session.log }, () => !session.stoppedReason);
    session.errors = 0;
    session.rateLimits = 0;
    session.lastError = null;
    if (state.songsQueued > queuedBefore) {
      console.log(`[dj] queued song #${state.songsQueued}, ${Math.round((state.remainingMs ?? 0) / 1000)}s of drive left`);
    }
    if ("stop" in result) finish(session, result.stop);
    else schedule(session, result.waitMs);
  } catch (e) {
    recover(session, e);
  }
}

/** Decides whether an error is worth another try, and when. */
function recover(session: Session, e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  session.lastError = message;
  const status = e instanceof SpotifyError ? e.status : undefined;
  session.log({ kind: "error", status });
  console.warn(`[dj] ${message}`);

  if (e instanceof SpotifyError) {
    if (e.status === 401) return finish(session, "Log in to Spotify again on the PC");
    if (e.quota) return finish(session, "Spotify's usage limit was reached");
    if (e.status === 429) {
      if (++session.rateLimits >= MAX_RATE_LIMITS) {
        return finish(session, "Spotify asked us to slow down too many times");
      }
      return schedule(session, Math.max(e.retryAfterMs ?? 30_000, 1_000));
    }
  }
  if (++session.errors >= MAX_ERRORS) return finish(session, `Gave up: ${message}`);
  schedule(session, Math.min(5_000 * 2 ** (session.errors - 1), 60_000));
}
