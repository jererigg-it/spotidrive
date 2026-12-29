// Walking, cycling and transit trips. The database keeps that a trip exists,
// where it's going and its state. The position and Google's times stay in
// memory (liveTrip.ts), so a restart loses them until the phone's next check-in.
import { randomUUID } from "node:crypto";
import type { EtaSnapshot } from "./eta";
import { checkIn, leftMs, newLive, settle, type AskRoute, type Fix, type LiveTrip } from "./liveTrip";
import { TERMINAL_STATES, pollDeadline } from "./pollPolicy";
import { buildDirectionsUrl, type Destination, type RouteMode } from "./routePlan";
import { askGoogle } from "./routes";
import { appendSnapshot, createRecord, ownTripId, type TripRecord } from "./tripStore";

// On globalThis so dev hot-reloads don't forget trips under way.
const g = globalThis as typeof globalThis & { __spotidriveLiveTrips?: Map<string, LiveTrip> };
const live = (g.__spotidriveLiveTrips ??= new Map());

export class NoRouteError extends Error {}

export async function startRouteTrip(
  userId: string,
  mode: RouteMode,
  destination: Destination,
  fix: Fix,
): Promise<{ tripId: string; launchUrl: string }> {
  // Ask first, so a mistyped place is caught before a trip exists.
  const plan = await askGoogle(fix, destination, mode, Date.now());
  if (!plan) throw new NoRouteError("Google can't find a way there from here. Try the full address.");

  const before = await ownTripId(userId, "latest");
  if (before) live.delete(before);
  const rec: TripRecord = {
    tripId: randomUUID(),
    name: "",
    mode,
    createdAt: new Date().toISOString(),
    destination,
    launchUrl: buildDirectionsUrl(destination, mode, plan.placeId),
    tokenExpiresAt: null,
    baseline: null,
    events: [],
    lastState: "NEW",
  };
  await createRecord(userId, rec);
  await track(rec, rec.mode!, fix, async () => plan);
  return { tripId: rec.tripId, launchUrl: rec.launchUrl };
}

/** Takes in a check-in from the phone and returns the trip as it is now. */
export async function trackTrip(rec: TripRecord, fix: Fix): Promise<TripRecord> {
  if (!rec.mode || TERMINAL_STATES.has(rec.lastState)) return rec;
  if (Date.now() >= pollDeadline(rec.createdAt, null)) return endRouteTrip(rec.tripId, rec);
  return track(rec, rec.mode, fix, (from, mode, leaving) => askGoogle(from, rec.destination, mode, leaving));
}

async function track(rec: TripRecord, mode: RouteMode, fix: Fix, ask: AskRoute): Promise<TripRecord> {
  let trip = live.get(rec.tripId);
  if (!trip) live.set(rec.tripId, (trip = newLive(mode)));
  await checkIn(trip, fix, Date.now(), ask);
  return settleTrip(rec);
}

/** Brings the stored state up to date with what's happened since the last check-in. */
export async function settleTrip(rec: TripRecord): Promise<TripRecord> {
  const trip = live.get(rec.tripId);
  if (!trip || TERMINAL_STATES.has(rec.lastState)) return rec;
  settle(trip, Date.now());
  if (trip.lost) return endRouteTrip(rec.tripId, rec);
  if (trip.arrivedAt !== null) trip.seen = trip.asked = trip.start = null; // no longer needed
  const state = trip.arrivedAt !== null ? "ARRIVED" : trip.estimate ? "ENROUTE" : "NEW";
  return state === rec.lastState ? rec : ((await appendSnapshot(rec.tripId, state, null)) ?? rec);
}

export async function endRouteTrip(tripId: string, rec?: TripRecord): Promise<TripRecord> {
  live.delete(tripId);
  return ((await appendSnapshot(tripId, "ENDED", null)) ?? rec) as TripRecord;
}

/** The newest reading, wherever this kind of trip keeps it. */
export function latestReading(rec: TripRecord): EtaSnapshot | null {
  if (!rec.mode) return rec.events.at(-1) ?? null;
  const trip = live.get(rec.tripId);
  const now = Date.now();
  const left = trip ? leftMs(trip, now) : null;
  if (!trip || left === null) return null;
  const at = new Date(trip.arrivedAt ?? now);
  return {
    observedAt: at.toISOString(),
    googleUpdatedAt: null,
    remainingSeconds: Math.round(left / 1000),
    remainingDistanceMeters: trip.arrivedAt !== null ? 0 : (trip.estimate?.metres ?? null),
    etaAt: new Date(at.getTime() + left).toISOString(),
    state: rec.lastState,
  };
}
