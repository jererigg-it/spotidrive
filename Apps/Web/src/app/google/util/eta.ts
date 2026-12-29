// Pure ETA logic (no imports) so it can be unit-tested with `node --test`.

/** One observation of the trip's remaining time, as reported by Google Maps. */
export type EtaSnapshot = {
  /** When our backend read this value from Google (ISO 8601). */
  observedAt: string;
  /** Google's own timestamp for the trip update, if present (ISO 8601). */
  googleUpdatedAt: string | null;
  remainingSeconds: number;
  remainingDistanceMeters: number | null;
  /** observedAt + remainingSeconds: the arrival time Google Maps implies. */
  etaAt: string;
  state: string;
};

/** Protobuf Duration / Timestamp `seconds` can arrive as number, string or Long. */
type LongLike = number | string | { toNumber(): number } | null | undefined;
type ProtoTime = { seconds?: LongLike; nanos?: number | null } | null | undefined;

function toNumber(v: LongLike): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return v.toNumber();
}

export function durationToSeconds(d: ProtoTime): number | null {
  if (!d) return null;
  const s = toNumber(d.seconds) ?? 0;
  return s + (d.nanos ?? 0) / 1e9;
}

export function timestampToIso(t: ProtoTime): string | null {
  const s = durationToSeconds(t);
  return s === null ? null : new Date(s * 1000).toISOString();
}

/** Minimal structural view of the Trip fields we use (keeps this file import-free). */
export type TripLike = {
  state?: unknown;
  updateTime?: ProtoTime;
  execution?: {
    remainingDuration?: ProtoTime;
    remainingDistanceMeters?: number | null;
  } | null;
};

/** Returns null when Google has not reported a remaining duration yet (e.g. trip still NEW). */
export function snapshotFromTrip(trip: TripLike, now: Date): EtaSnapshot | null {
  const remaining = durationToSeconds(trip.execution?.remainingDuration);
  if (remaining === null) return null;
  const seconds = Math.round(remaining);
  return {
    observedAt: now.toISOString(),
    googleUpdatedAt: timestampToIso(trip.updateTime),
    remainingSeconds: seconds,
    remainingDistanceMeters: trip.execution?.remainingDistanceMeters ?? null,
    etaAt: new Date(now.getTime() + seconds * 1000).toISOString(),
    state: String(trip.state ?? "STATE_UNSPECIFIED"),
  };
}

/** True if `next` carries new information compared with `prev`. */
export function isNewEstimate(prev: EtaSnapshot | undefined, next: EtaSnapshot): boolean {
  if (!prev) return true;
  if (next.googleUpdatedAt && prev.googleUpdatedAt) {
    return next.googleUpdatedAt !== prev.googleUpdatedAt;
  }
  return (
    prev.remainingSeconds !== next.remainingSeconds ||
    prev.remainingDistanceMeters !== next.remainingDistanceMeters ||
    prev.state !== next.state
  );
}

/**
 * Remaining time now, allowing for time elapsed since the snapshot was taken
 * (Google only updates about every 60 s).
 */
export function remainingNow(s: EtaSnapshot, now: Date): number {
  const age = (now.getTime() - Date.parse(s.observedAt)) / 1000;
  return Math.max(0, Math.round(s.remainingSeconds - Math.max(0, age)));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isTripId(id: string): boolean {
  return UUID_RE.test(id);
}

/** Builds the Google Maps Navigation Connect launch URL. Exactly one destination. */
export function buildLaunchUrl(
  dest: { placeId: string } | { destination: string },
  token: string,
): string {
  const p = new URLSearchParams({ api: "1" });
  if ("placeId" in dest) p.set("destination_place_id", dest.placeId);
  else p.set("destination", dest.destination);
  p.set("dir_action", "navigate");
  // Without this, Maps may walk to somewhere close, and only driving is supported.
  p.set("travelmode", "driving");
  p.set("action_token", token);
  return `https://www.google.com/maps/dir/?${p.toString()}`;
}
