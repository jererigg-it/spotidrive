import { getTrip, stateName } from "./navconnect";
import { snapshotFromTrip, type TripLike } from "./eta";
import { appendSnapshot, readRecord, type TripRecord } from "./tripStore";

const TERMINAL = new Set(["ARRIVED", "FAILED", "CLIENT_ERROR"]);

/**
 * Pulls the trip from Google (GetTrip) and appends a snapshot if it carries a
 * new estimate. Finished trips are served from the store without calling Google.
 * Returns null if we have no record of this trip.
 */
export async function refreshTrip(tripId: string): Promise<TripRecord | null> {
  const rec = await readRecord(tripId);
  if (!rec) return null;
  if (TERMINAL.has(rec.lastState)) return rec;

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
    baseline: rec.baseline,
    latest: rec.events.at(-1) ?? null,
    history: rec.events,
  };
}
