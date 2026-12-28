// The trips table: each trip belongs to one user, and its record is kept as JSON.
// Routes must go through ownTripId() before reading a trip, so nobody can open
// someone else's. The poller works on every trip, whoever owns it.
import { db } from "@/app/account/util/db";
import { isNewEstimate, type EtaSnapshot } from "./eta";
import type { RouteMode } from "./routePlan";

export type TripRecord = {
  tripId: string;
  /** Full Google resource name, e.g. projects/123/trips/<uuid>. */
  name: string;
  /** Set for trips followed by location (routeTrips.ts); missing for driving. */
  mode?: RouteMode;
  createdAt: string;
  destination: { placeId: string } | { destination: string };
  /** Contains the trip token; never returned by the read endpoints. */
  launchUrl: string;
  tokenExpiresAt: string | null;
  /** First estimate received. Set once, never overwritten. */
  baseline: EtaSnapshot | null;
  /** Every distinct estimate, oldest first (baseline is events[0]). */
  events: EtaSnapshot[];
  lastState: string;
};

const parse = (row: Record<string, unknown> | undefined) =>
  row ? (JSON.parse(row.record as string) as TripRecord) : null;

export async function createRecord(userId: string, rec: TripRecord): Promise<void> {
  db()
    .prepare("INSERT INTO trips (id, user_id, created_at, record) VALUES (?, ?, ?, ?)")
    .run(rec.tripId, userId, rec.createdAt, JSON.stringify(rec));
}

export async function readRecord(tripId: string): Promise<TripRecord | null> {
  return parse(db().prepare("SELECT record FROM trips WHERE id = ?").get(tripId));
}

/** Ids of every stored trip, for the poller (unordered). */
export async function listTripIds(): Promise<string[]> {
  return db().prepare("SELECT id FROM trips").all().map((row) => row.id as string);
}

/**
 * Turns the id in a request ("latest" or a trip id) into a trip this user
 * owns. Null if there isn't one, which looks the same as "doesn't exist".
 */
export async function ownTripId(userId: string, wanted: string): Promise<string | null> {
  const row =
    wanted === "latest"
      ? db().prepare("SELECT id FROM trips WHERE user_id = ? ORDER BY created_at DESC LIMIT 1").get(userId)
      : db().prepare("SELECT id FROM trips WHERE user_id = ? AND id = ?").get(userId, wanted);
  return (row?.id as string | undefined) ?? null;
}

export async function appendSnapshot(
  tripId: string,
  state: string,
  snap: EtaSnapshot | null,
): Promise<TripRecord | null> {
  // Read, change and save with no `await` in between, so two polls answering
  // at the same time can't overwrite each other's reading.
  const rec = parse(db().prepare("SELECT record FROM trips WHERE id = ?").get(tripId));
  if (!rec) return null;
  let changed = rec.lastState !== state;
  rec.lastState = state;
  if (snap && isNewEstimate(rec.events.at(-1), snap)) {
    rec.events.push(snap);
    if (!rec.baseline) rec.baseline = snap;
    changed = true;
  }
  if (changed) db().prepare("UPDATE trips SET record = ? WHERE id = ?").run(JSON.stringify(rec), tripId);
  return rec;
}
