// Lays the songs out over the time left, for the picture of the trip.

export type Stretch = {
  kind: "now" | "next" | "choosing" | "favourite";
  /** Where it starts and ends, from 0 (here) to 1 (arriving). */
  from: number;
  to: number;
  name: string | null;
  ms: number;
};

export type SongsAhead = {
  /** Null while there's no estimate. */
  tripMs: number | null;
  /** What's left of the song on now. */
  nowMs: number;
  next: { name: string; ms: number } | null;
  favourites: { name: string; ms: number }[];
};

const LEAST_CHOOSING_MS = 30_000; // a shorter gap is only the timing being rough

/**
 * Now, then next, then time that's still open, then the favourites, which end on
 * arrival. If they run past it, the last one that starts in time reaches the end.
 */
export function songStretches({ tripMs, nowMs, next, favourites }: SongsAhead): Stretch[] {
  if (tripMs === null || tripMs <= 0) return [];
  const stretches: Stretch[] = [];
  let at = 0;
  function add(kind: Stretch["kind"], name: string | null, ms: number) {
    const from = at;
    at = Math.min(tripMs!, at + Math.max(0, ms));
    if (at > from) stretches.push({ kind, name, ms: at - from, from: from / tripMs!, to: at / tripMs! });
  }
  add("now", null, nowMs);
  if (next) add("next", next.name, next.ms);
  const favouriteMs = favourites.reduce((sum, song) => sum + song.ms, 0);
  const open = tripMs - at - favouriteMs;
  if (open >= LEAST_CHOOSING_MS) add("choosing", null, open);
  favourites.forEach((song, i) => {
    // The last one always reaches the end, however rough the timing.
    add("favourite", song.name, i === favourites.length - 1 ? tripMs : song.ms);
  });
  return stretches;
}
