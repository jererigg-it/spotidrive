// Pure scheduling rules for the background trip poller (no imports, so it can
// be unit-tested with `node --test`). The poller itself lives in poller.ts.

/** States after which nothing new will come. ENDED is ours: stopped in the app. */
export const TERMINAL_STATES = new Set(["ARRIVED", "FAILED", "CLIENT_ERROR", "ENDED"]);

/** Google trip tokens last 12 h; after that the trip can't be continued. */
export const TRIP_LIFETIME_MS = 12 * 60 * 60 * 1000;

export type PollOptions = {
  /** While ENROUTE. Google updates roughly every 60 s, so 30 s misses nothing. */
  activeMs: number;
  /** NEW / SUSPENDED / unknown: nothing is moving, check less often. */
  idleMs: number;
  /** Upper bound for the error backoff. */
  maxBackoffMs: number;
  /** Give up after this many failures in a row. */
  maxErrors: number;
};

export const DEFAULT_POLL_OPTIONS: PollOptions = {
  activeMs: 30_000,
  idleMs: 120_000,
  maxBackoffMs: 10 * 60_000,
  maxErrors: 20,
};

export type PollInput = {
  /** Last known trip state, or null if we have never read it. */
  state: string | null;
  now: number;
  /** Epoch ms after which polling stops (see pollDeadline). */
  deadline: number;
  /** Failures in a row, including the one that just happened (0 on success). */
  consecutiveErrors: number;
  /** gRPC code of the last failure, if any. */
  errorCode?: number | null;
  /** True if our own record of the trip has disappeared. */
  missing?: boolean;
};

export type PollDecision = { stop: true; reason: string } | { stop: false; delayMs: number };

/** gRPC NOT_FOUND: Google no longer knows the trip; retrying won't help. */
const GRPC_NOT_FOUND = 5;

export function nextPoll(i: PollInput, o: PollOptions = DEFAULT_POLL_OPTIONS): PollDecision {
  if (i.missing) return { stop: true, reason: "trip record missing" };
  if (i.state && TERMINAL_STATES.has(i.state)) return { stop: true, reason: `trip ${i.state}` };
  if (i.now >= i.deadline) return { stop: true, reason: "trip token expired" };

  if (i.consecutiveErrors > 0) {
    if (i.errorCode === GRPC_NOT_FOUND) return { stop: true, reason: "trip not found at Google" };
    if (i.consecutiveErrors >= o.maxErrors) {
      return { stop: true, reason: `${i.consecutiveErrors} errors in a row` };
    }
    const backoff = Math.min(o.activeMs * 2 ** (i.consecutiveErrors - 1), o.maxBackoffMs);
    return { stop: false, delayMs: clampToDeadline(backoff, i) };
  }

  const base = i.state === "ENROUTE" ? o.activeMs : o.idleMs;
  return { stop: false, delayMs: clampToDeadline(base, i) };
}

function clampToDeadline(delay: number, i: PollInput): number {
  return Math.max(1_000, Math.min(delay, i.deadline - i.now));
}

/** When polling must stop: the trip token's expiry, else 12 h after creation. */
export function pollDeadline(createdAt: string, tokenExpiresAt: string | null): number {
  const expiry = tokenExpiresAt ? Date.parse(tokenExpiresAt) : NaN;
  return Number.isFinite(expiry) ? expiry : Date.parse(createdAt) + TRIP_LIFETIME_MS;
}

/** Reads NAVCONNECT_POLL_SECONDS (active interval); idle is 4× that. */
export function optionsFromEnv(raw: string | undefined): PollOptions {
  const s = Number(raw);
  if (!raw || !Number.isFinite(s) || s < 5) return DEFAULT_POLL_OPTIONS;
  return { ...DEFAULT_POLL_OPTIONS, activeMs: s * 1000, idleMs: s * 4000 };
}
