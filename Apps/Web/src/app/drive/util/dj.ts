// The drive DJ: runs on the server and queues songs so the music ends on arrival.
// The rules are in djSteps.ts and the song choice in songPicker.ts; this file
// connects them to Spotify and Google and keeps the timer going.
//
// One DJ per user, held in memory only (no Spotify data is saved to disk), so
// restarting the server stops them all. State lives on globalThis so dev hot-reloads
// don't lose track of them.
import { TERMINAL_STATES, pollDeadline } from "@/app/google/util/pollPolicy";
import { remainingNow } from "@/app/google/util/eta";
import { ownTripId, readRecord } from "@/app/google/util/tripStore";
import { latestReading } from "@/app/google/util/routeTrips";
import { refreshTrip } from "@/app/google/util/trips";
import { addToQueue, currentSong, pausePlayback, SpotifyError } from "@/app/spotify/util/player";
import { addSong, changeEnding, describeEnding, endingOf, newState, overlapOf, songsLeft, step } from "./djSteps";
import type { Deps, DjSong, DjState, Drive, Ending, LogEvent } from "./djSteps";
import { newLog, type DriveLog } from "./driveLog";
import { pickNext, type Plan } from "./songPicker";

const MAX_ERRORS = 10;
const MAX_RATE_LIMITS = 5; // Spotify's advice: three to five attempts

type Session = {
  userId: string;
  playlist: string;
  state: DjState;
  log: DriveLog;
  timer: ReturnType<typeof setTimeout> | null;
  errors: number;
  rateLimits: number;
  lastError: string | null;
  stoppedReason: string | null;
  /** The drive's times mustn't be written to the log (see Drive in djSteps.ts). */
  hideTimes: boolean;
};

const g = globalThis as typeof globalThis & {
  /** Each user's current or last DJ, by user id. */
  __spotidriveDjs?: Map<string, Session>;
};
const djs = (g.__spotidriveDjs ??= new Map());

const depsFor = (session: Session): Deps => ({
  playing: () => currentSong(session.userId),
  async drive(fresh) {
    const drive = await currentDrive(session.userId, fresh);
    session.hideTimes = drive?.dontStore ?? false;
    return drive;
  },
  queue: (uri) => addToQueue(session.userId, uri),
  pause: () => pausePlayback(session.userId),
  log: (event) => session.log(session.hideTimes ? withoutTimes(event) : event),
  pick: (gapMs, pool, played, plan) => pickNext(gapMs, pool, played, Math.random, plan),
  now: () => Date.now(),
});

const withoutTimes = (event: LogEvent): LogEvent =>
  "driveLeftMs" in event ? { ...event, driveLeftMs: null } : event;

/**
 * How much drive is left once the current song ends, for choosing songs.
 * null = no estimate yet, or no trip. Songs overlap by `overlapMs` (crossfade).
 */
export async function roomLeft(userId: string) {
  const overlapMs = overlapOf(djs.get(userId)?.state.overlaps ?? []);
  const drive = await currentDrive(userId, false);
  if (!drive || drive.arrived) return { trip: false, roomMs: null, overlapMs };
  if (drive.remainingMs === null) return { trip: true, roomMs: null, overlapMs };
  // Without Spotify's answer, the whole drive is the best guess.
  const playing = await currentSong(userId).catch(() => null);
  const songLeftMs = playing?.isPlaying ? (playing.song?.leftMs ?? 0) : 0;
  const roomMs = drive.remainingMs - Math.max(0, songLeftMs - overlapMs);
  return { trip: true, roomMs: Math.max(0, roomMs), overlapMs };
}

/** The user's newest trip, or null if there's none worth following. */
export async function currentDrive(userId: string, fresh: boolean): Promise<Drive> {
  const id = await ownTripId(userId, "latest");
  if (!id) return null;
  // If Google can't be reached, the last stored reading is still useful.
  let rec = await readRecord(id);
  if (fresh || rec?.mode) rec = await refreshTrip(id).catch(() => rec);
  if (!rec) return null;
  const latest = latestReading(rec);
  const dontStore = rec.mode !== undefined;
  if (rec.lastState === "ARRIVED") {
    // Google's own time for it: we may only find out up to 30 s later.
    const at = latest?.state === "ARRIVED" ? Date.parse(latest.googleUpdatedAt ?? latest.observedAt) : NaN;
    return { arrived: true, remainingMs: 0, arrivedAt: at || undefined, tripId: id, dontStore };
  }
  if (TERMINAL_STATES.has(rec.lastState)) return null;
  if (Date.now() >= pollDeadline(rec.createdAt, rec.tokenExpiresAt)) return null;

  if (!latest) return { arrived: false, remainingMs: null, tripId: id, dontStore };
  // While suspended nothing is counting down, so don't take time off.
  const seconds =
    rec.lastState === "SUSPENDED" ? latest.remainingSeconds : remainingNow(latest, new Date());
  return { arrived: false, remainingMs: seconds * 1000, tripId: id, dontStore };
}

export function startDj(
  userId: string,
  playlist: string,
  pool: DjSong[],
  plan: Plan<DjSong>,
  ending: Ending,
  tripId?: string,
): void {
  const before = djs.get(userId);
  const added = before?.state.added ?? []; // still waiting in Spotify's queue
  stopDj(userId, "Replaced");
  const session: Session = {
    userId,
    playlist,
    state: { ...newState(pool, before?.state, ending, plan), added },
    log: newLog(userId),
    timer: null,
    errors: 0,
    rateLimits: 0,
    lastError: null,
    stoppedReason: null,
    hideTimes: false,
  };
  djs.set(userId, session);
  const { first, last } = plan;
  session.log({
    kind: "started",
    tripId,
    songs: pool.length,
    chosen: first.length,
    favourites: last.length,
    ending,
  });
  console.log(`[dj] started with ${pool.length} songs`);
  schedule(session, 0);
}

export function stopDj(userId: string, reason = "Stopped"): void {
  const session = djs.get(userId);
  if (session) finish(session, reason);
}

/** Stops the DJ and the music. False if Spotify may still be playing. */
export async function stopMusic(userId: string): Promise<boolean> {
  stopDj(userId);
  try {
    await pausePlayback(userId);
    return true;
  } catch (e) {
    // Spotify answers 403 if it's already paused, and 404 if it's closed.
    return e instanceof SpotifyError && (e.status === 403 || e.status === 404);
  }
}

/** The user queued a song themselves, so the DJ has to plan around it. */
export function songAdded(userId: string, song: DjSong): void {
  const session = djs.get(userId);
  if (session && !session.stoppedReason) addSong(session.state, song);
}

/** Switches ending on a drive that's already running. */
export function setDjEnding(userId: string, ending: Ending): void {
  const session = djs.get(userId);
  if (!session || session.stoppedReason || session.state.ending === ending) return;
  changeEnding(session.state, ending);
  session.log({ kind: "ending changed", ending });
}

/** What the app shows. */
export function djStatus(userId: string) {
  const s = djs.get(userId);
  if (!s) return { active: false as const };
  return {
    active: !s.stoppedReason,
    playlist: s.playlist,
    note: s.stoppedReason ?? s.state.note,
    next: s.stoppedReason ? null : (s.state.next?.name ?? s.state.added[0]?.name ?? null),
    songsQueued: s.state.songsQueued,
    // Optional because a DJ started before a dev hot-reload won't have a plan.
    favourites: s.state.plan?.last.length ?? 0,
    lastError: s.lastError,
    ...(s.stoppedReason ? {} : { ending: s.state.ending, ...songsLeft(s.state) }),
    /** e.g. "The music ended 20 s after you arrived"; null until it's over. */
    result: s.stoppedReason ? describeEnding(s.state) : null,
  };
}

function finish(session: Session, reason: string) {
  if (session.stoppedReason) return;
  if (session.timer) clearTimeout(session.timer);
  session.timer = null;
  session.stoppedReason = reason;
  // Don't hold on to Spotify data once finished.
  session.state.pool = [];
  session.state.plan = { first: [], last: [] };
  session.state.added = [];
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
    const result = await step(state, depsFor(session), () => !session.stoppedReason);
    session.errors = 0;
    session.rateLimits = 0;
    session.lastError = null;
    if (state.songsQueued > queuedBefore) {
      const left = session.hideTimes ? "" : `, ${Math.round((state.remainingMs ?? 0) / 1000)}s of drive left`;
      console.log(`[dj] queued song #${state.songsQueued}${left}`);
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
    if (e.status === 401) return finish(session, "Connect Spotify again in the app");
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
