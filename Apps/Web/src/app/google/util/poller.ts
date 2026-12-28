// Background poller: keeps pulling each active trip from Google (GetTrip) so
// every ETA update is stored even while the phone app is in the background
// (Maps is in front during a drive, so the app's own timers are paused).
//
// - Started for each new trip by POST /google/api/trip.
// - Resumed for still-active trips on server start (src/instrumentation.ts).
// - Stops on ARRIVED / FAILED / CLIENT_ERROR, when the 12 h token expires,
//   or after repeated errors (rules in pollPolicy.ts).
//
// State lives on globalThis so dev hot-reloads don't start duplicate timers.
// In-process only: one `next dev` / `next start` server is assumed.
import { nextPoll, optionsFromEnv, pollDeadline } from "./pollPolicy";
import { listTripIds, readRecord } from "./tripStore";
import { refreshTrip } from "./trips";

type Entry = {
  timer: ReturnType<typeof setTimeout> | null;
  deadline: number;
  startedAt: string;
  lastPollAt: string | null;
  lastState: string | null;
  polls: number;
  /** Stored ETA snapshots so far (for logging new ones). */
  events: number;
  consecutiveErrors: number;
  lastError: string | null;
  stoppedReason: string | null;
};

export type PollerStatus = Omit<Entry, "timer" | "deadline"> & {
  active: boolean;
  nextPollAt: string | null;
  deadline: string;
};

const g = globalThis as typeof globalThis & {
  __spotidrivePolls?: Map<string, Entry>;
  __spotidriveNextAt?: Map<string, number>;
};
const polls = (g.__spotidrivePolls ??= new Map());
const nextAt = (g.__spotidriveNextAt ??= new Map());

const options = optionsFromEnv(process.env.NAVCONNECT_POLL_SECONDS);

function log(tripId: string, msg: string) {
  console.log(`[poller] ${tripId.slice(0, 8)} ${msg}`);
}

/** Starts polling a trip (no-op if it's already being polled). */
export async function startPolling(tripId: string): Promise<void> {
  const existing = polls.get(tripId);
  if (existing && !existing.stoppedReason) return;

  const rec = await readRecord(tripId);
  if (!rec || rec.mode) return; // no Navigation Connect trip to ask about
  const entry: Entry = {
    timer: null,
    deadline: pollDeadline(rec.createdAt, rec.tokenExpiresAt),
    startedAt: new Date().toISOString(),
    lastPollAt: null,
    lastState: rec.lastState,
    polls: 0,
    events: rec.events.length,
    consecutiveErrors: 0,
    lastError: null,
    stoppedReason: null,
  };
  polls.set(tripId, entry);
  const first = nextPoll({
    state: rec.lastState,
    now: Date.now(),
    deadline: entry.deadline,
    consecutiveErrors: 0,
  }, options);
  if (first.stop) {
    entry.stoppedReason = first.reason;
    return;
  }
  log(tripId, `started (${rec.lastState}), first poll in ${Math.round(first.delayMs / 1000)}s`);
  schedule(tripId, entry, first.delayMs);
}

export function stopPolling(tripId: string, reason = "stopped"): void {
  const entry = polls.get(tripId);
  if (!entry || entry.stoppedReason) return;
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  entry.stoppedReason = reason;
  nextAt.delete(tripId);
  log(tripId, `stopped: ${reason} (${entry.polls} polls)`);
}

export function pollerStatus(tripId: string): PollerStatus | null {
  const e = polls.get(tripId);
  if (!e) return null;
  const at = nextAt.get(tripId);
  return {
    startedAt: e.startedAt,
    lastPollAt: e.lastPollAt,
    lastState: e.lastState,
    polls: e.polls,
    events: e.events,
    consecutiveErrors: e.consecutiveErrors,
    lastError: e.lastError,
    stoppedReason: e.stoppedReason,
    active: !e.stoppedReason,
    nextPollAt: at ? new Date(at).toISOString() : null,
    deadline: new Date(e.deadline).toISOString(),
  };
}

/** On server start: resume polling for every trip that can still change. */
export async function resumeActivePolls(): Promise<number> {
  let started = 0;
  for (const id of await listTripIds()) {
    const before = polls.get(id);
    await startPolling(id);
    const after = polls.get(id);
    if (after && after !== before && !after.stoppedReason) started++;
  }
  if (started) console.log(`[poller] resumed ${started} active trip(s)`);
  return started;
}

function schedule(tripId: string, entry: Entry, delayMs: number) {
  nextAt.set(tripId, Date.now() + delayMs);
  entry.timer = setTimeout(() => void tick(tripId, entry), delayMs);
  // Don't keep the process alive just for polling.
  entry.timer.unref?.();
}

async function tick(tripId: string, entry: Entry) {
  if (polls.get(tripId) !== entry || entry.stoppedReason) return;
  entry.timer = null;

  let missing = false;
  let errorCode: number | null = null;
  try {
    const rec = await refreshTrip(tripId);
    if (!rec) {
      missing = true;
    } else {
      entry.lastState = rec.lastState;
      entry.consecutiveErrors = 0;
      entry.lastError = null;
      if (rec.events.length > entry.events) {
        entry.events = rec.events.length;
        const last = rec.events.at(-1)!;
        log(tripId, `${rec.lastState} ${last.remainingSeconds}s left (event #${rec.events.length})`);
      }
    }
  } catch (e) {
    const err = e as { code?: number; details?: string; message?: string };
    errorCode = typeof err.code === "number" ? err.code : null;
    entry.consecutiveErrors++;
    entry.lastError = `${errorCode ?? ""} ${err.details || err.message || String(e)}`.trim();
    log(tripId, `poll failed (${entry.consecutiveErrors} in a row): ${entry.lastError}`);
  }
  entry.polls++;
  entry.lastPollAt = new Date().toISOString();

  const decision = nextPoll({
    state: entry.lastState,
    now: Date.now(),
    deadline: entry.deadline,
    consecutiveErrors: entry.consecutiveErrors,
    errorCode,
    missing,
  }, options);
  if (decision.stop) stopPolling(tripId, decision.reason);
  else schedule(tripId, entry, decision.delayMs);
}
