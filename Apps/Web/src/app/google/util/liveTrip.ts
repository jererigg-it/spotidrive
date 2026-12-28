// Follows a walking, cycling or transit trip from the phone's location. Google
// and the clock are passed in, so tests can run whole journeys in moments.
//
// Everything here stays in memory and only for the trip: Google's terms don't
// allow its times to be stored, and nobody's location should be.
import {
  TOO_FAST_TO_WALK,
  arrivalOnBoard,
  arrivalTime,
  metresBetween,
  rideNow,
  type Point,
  type RouteMode,
  type RoutePlan,
} from "./routePlan";

/** Where the phone says it is. Speed is in metres a second. */
export type Fix = Point & { accuracy: number | null; speed: number | null };

/** Asks Google for the way from here. `leaving` can be in the past for transit. */
export type AskRoute = (from: Point, mode: RouteMode, leaving: number) => Promise<RoutePlan | null>;

export type LiveTrip = {
  mode: RouteMode;
  /** Where the route ends: the door, not the middle of the building. */
  end: Point | null;
  estimate: { at: number; leftMs: number; metres: number | null } | null;
  /** Where and when Google was last asked about the whole way there. */
  asked: { at: number; from: Point } | null;
  /** Transit only: the start of the journey now being followed. */
  start: { at: number; from: Point } | null;
  seen: { at: number; fix: Fix } | null;
  arrivedAt: number | null;
  /** No word from the phone long after it should have arrived. */
  lost: boolean;
  busy: boolean;
};

const MIN = 60_000;
const ASK_EVERY_MS = 55_000; // just under a minute, so a check-in every 20 s lines up
const ASK_NEAR_END_MS = 15_000;
const NEAR_END_MS = 3 * MIN;
/** Moving less than this between two questions counts as standing still. */
const STILL_M = 25;
const STILL_MAX_MS = 5 * MIN;

export function newLive(mode: RouteMode): LiveTrip {
  return {
    mode, end: null, estimate: null, asked: null, start: null,
    seen: null, arrivedAt: null, lost: false, busy: false,
  };
}

/** Time left now, counting down since the last estimate. Null = none yet. */
export function leftMs(live: LiveTrip, now: number): number | null {
  if (live.arrivedAt !== null) return 0;
  return live.estimate && Math.max(0, live.estimate.leftMs - (now - live.estimate.at));
}

/** Takes in the phone's latest position, asking Google again when it's time to. */
export async function checkIn(live: LiveTrip, fix: Fix, now: number, ask: AskRoute): Promise<void> {
  if (live.arrivedAt !== null) return;
  live.seen = { at: now, fix };
  live.lost = false;
  if (atTheDoor(live, fix)) {
    live.arrivedAt = now;
    return;
  }

  const left = leftMs(live, now);
  const wait = left !== null && left < NEAR_END_MS ? ASK_NEAR_END_MS : ASK_EVERY_MS;
  if (live.busy || (live.asked && now - live.asked.at < wait)) return;
  if (standingStill(live, fix, now)) {
    // Still as far away as before, so the arrival moves back instead.
    live.estimate!.at = now;
    return;
  }

  live.busy = true;
  try {
    await (live.mode === "transit" ? askTransit(live, fix, now, ask) : askDirect(live, fix, now, ask));
    // Big places have several ends, and Google may just have switched to this one.
    if (atTheDoor(live, fix)) live.arrivedAt = now;
  } catch (e) {
    // Keep counting down from the last estimate; the next check-in tries again.
    console.warn("[route]", e instanceof Error ? e.message : e);
  } finally {
    live.busy = false;
  }
}

async function askDirect(live: LiveTrip, here: Fix, now: number, ask: AskRoute) {
  const plan = await ask(here, live.mode, now);
  if (!plan) return;
  live.asked = { at: now, from: here };
  live.end = plan.end;
  live.estimate = { at: now, leftMs: plan.movingMs, metres: plan.metres };
}

async function askTransit(live: LiveTrip, here: Fix, now: number, ask: AskRoute) {
  // Ask about the same journey again, from where it started, to see whether
  // they've boarded something since.
  if (live.start) {
    const plan = await ask(live.start.from, "transit", live.start.at);
    const ride = plan && rideNow(plan, here, now);
    if (plan && ride) {
      live.asked = { at: now, from: here };
      live.estimate = { at: now, leftMs: arrivalOnBoard(plan, ride, here, now) - now, metres: null };
      return;
    }
  }
  // On foot or waiting: a fresh plan from here is right, and starts again.
  const plan = await ask(here, "transit", now);
  if (!plan) return;
  live.start = live.asked = { at: now, from: here };
  live.end = plan.end;
  live.estimate = { at: now, leftMs: arrivalTime(plan, now) - now, metres: plan.metres };
}

function standingStill(live: LiveTrip, here: Fix, now: number): boolean {
  if (live.mode === "transit" || !live.asked || !live.estimate) return false; // buses don't wait
  return now - live.asked.at < STILL_MAX_MS && metresBetween(live.asked.from, here) < STILL_M;
}

function atTheDoor(live: LiveTrip, fix: Fix): boolean {
  if (!live.end) return false;
  if (live.mode !== "bicycle" && (fix.speed ?? 0) > TOO_FAST_TO_WALK) return false; // passing by
  return metresBetween(fix, live.end) <= 35 + Math.min(fix.accuracy ?? 0, 30);
}

/** Decides what silence means: indoors at the destination, or gone. */
export function settle(live: LiveTrip, now: number): void {
  if (!live.seen || !live.end || live.arrivedAt !== null) return;
  const quietMs = now - live.seen.at;
  if (quietMs > 3 * MIN && metresBetween(live.seen.fix, live.end) <= 150) {
    live.arrivedAt = now;
    return;
  }
  const due = live.estimate ? live.estimate.at + live.estimate.leftMs : live.seen.at;
  if (now > Math.max(due, live.seen.at) + 30 * MIN) live.lost = true;
}
