import { getTrip, stateName } from "./navconnect";
import { snapshotFromTrip, type TripLike } from "./eta";
import { TERMINAL_STATES as TERMINAL } from "./pollPolicy";
import { latestReading, settleTrip } from "./routeTrips";
import { appendSnapshot, readRecord, type TripRecord } from "./tripStore";

/**
 * Pulls the trip from Google (GetTrip) and appends a snapshot if it carries a
 * new estimate. Finished trips are served from the store without calling Google,
 * and trips followed by location get their news from the phone instead.
 * Returns null if we have no record of this trip.
 */
export async function refreshTrip(tripId: string): Promise<TripRecord | null> {
  const rec = await readRecord(tripId);
  if (!rec) return null;
  if (TERMINAL.has(rec.lastState)) return rec;
  if (rec.mode) return settleTrip(rec);

  const trip = await getTrip(rec.name);
  const snap = snapshotFromTrip(trip as TripLike, new Date());
  return appendSnapshot(tripId, stateName(trip), snap);
}

/** The shape returned to clients: never includes the trip token / launch URL. */
export function publicView(rec: TripRecord) {
  return {
    tripId: rec.tripId,
    createdAt: rec.createdAt,
    destination: rec.destination,
    state: rec.lastState,
    mode: rec.mode ?? "drive",
    baseline: rec.baseline,
    latest: latestReading(rec),
    history: rec.events,
  };
}
