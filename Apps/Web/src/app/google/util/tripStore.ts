// Append-only JSON store for trips: one file per trip under Apps/Web/data/trips (gitignored).
import { promises as fs } from "node:fs";
import path from "node:path";
import { isNewEstimate, isTripId, type EtaSnapshot } from "./eta";

export type TripRecord = {
  tripId: string;
  /** Full Google resource name, e.g. projects/123/trips/<uuid>. */
  name: string;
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

const DIR = path.join(process.cwd(), "data", "trips");

function fileFor(tripId: string): string {
  // Validated so the id can't be used for path traversal.
  if (!isTripId(tripId)) throw new Error("Invalid trip id");
  return path.join(DIR, `${tripId}.json`);
}

async function write(rec: TripRecord): Promise<void> {
  await fs.mkdir(DIR, { recursive: true });
  const file = fileFor(rec.tripId);
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(rec, null, 2), "utf8");
  await fs.rename(tmp, file); // atomic replace on the same volume
}

export async function createRecord(rec: TripRecord): Promise<void> {
  await write(rec);
}

export async function readRecord(tripId: string): Promise<TripRecord | null> {
  try {
    return JSON.parse(await fs.readFile(fileFor(tripId), "utf8")) as TripRecord;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Ids of every stored trip (unordered). */
export async function listTripIds(): Promise<string[]> {
  let names: string[];
  try {
    names = await fs.readdir(DIR);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  return names
    .filter((n) => n.endsWith(".json"))
    .map((n) => n.slice(0, -".json".length))
    .filter(isTripId);
}

/** Most recently created trip, or null if none exist. */
export async function latestTripId(): Promise<string | null> {
  let best: { id: string; created: string } | null = null;
  for (const id of await listTripIds()) {
    const rec = await readRecord(id);
    if (rec && (!best || rec.createdAt > best.created)) best = { id, created: rec.createdAt };
  }
  return best?.id ?? null;
}

// Serialise writes per trip so two concurrent polls can't lose an event.
const locks = new Map<string, Promise<unknown>>();

export function appendSnapshot(
  tripId: string,
  state: string,
  snap: EtaSnapshot | null,
): Promise<TripRecord | null> {
  const prev = locks.get(tripId) ?? Promise.resolve();
  const next = prev.then(async () => {
    const rec = await readRecord(tripId);
    if (!rec) return null;
    let changed = rec.lastState !== state;
    rec.lastState = state;
    if (snap && isNewEstimate(rec.events.at(-1), snap)) {
      rec.events.push(snap);
      if (!rec.baseline) rec.baseline = snap;
      changed = true;
    }
    if (changed) await write(rec);
    return rec;
  });
  locks.set(tripId, next.catch(() => undefined));
  return next;
}
