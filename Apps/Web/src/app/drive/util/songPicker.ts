// Chooses the next song so the music ends about when the drive does.
// Pure logic: no Spotify, Google or clock in here, so it can be tested anywhere.
//
// Jerry's rules (28 Dec 2026):
// - One song at a time, because Spotify can't remove a song from the queue.
// - Shuffle for most of the drive, then choose the last few songs to fit.
// - Aim to finish on arrival. If it can't land exactly, late beats early.

export type Song = { uri: string; duration_ms: number };

/**
 * When to aim to finish, relative to arriving: 0 is on arrival, positive is
 * later, negative is earlier. Tune this after more test drives: on the first
 * one, Google's estimate ran up to 100 s long near the end.
 */
export const TARGET_LATE_MS = 0;
/** Finishing early counts this many times worse than finishing late. */
const EARLY_PENALTY = 2;
/** Any ending this close to the target will do; keeps the last songs varied. */
const GOOD_ENOUGH_MS = 10_000;
/** Three-song endings are only searched among this many songs, for speed. */
const TRIPLE_SAMPLE = 100;

/**
 * @param gapMs  drive time left once the current song has finished
 * @param pool   every song in the chosen playlist
 * @param played uris already used on this drive, oldest first
 * @returns the song to queue next, or null when adding nothing is the best fit
 */
export function pickNext<T extends Song>(
  gapMs: number,
  pool: T[],
  played: string[] = [],
  random: () => number = Math.random,
): T | null {
  const songs = shuffle(available(pool, played), random);
  if (songs.length === 0) return null;

  // Far from the end: any song will do, as long as it leaves room for another.
  const average = songs.reduce((sum, s) => sum + s.duration_ms, 0) / songs.length;
  if (gapMs > average * 2.5) {
    const roomy = songs.find((s) => gapMs - s.duration_ms >= average);
    if (roomy) return roomy;
  }
  return bestEnding(gapMs, songs);
}

/** How bad it is to fill `gapMs` with `musicMs` of songs. 0 is perfect. */
export function endingCost(gapMs: number, musicMs: number): number {
  const miss = musicMs - gapMs - TARGET_LATE_MS;
  return miss >= 0 ? miss : -miss * EARLY_PENALTY;
}

/**
 * Tries stopping now, then every 1, 2 and 3 song ending, and returns the first
 * song of the best one. Only that song gets queued: the rest is worked out
 * again next time, with a newer estimate.
 */
function bestEnding<T extends Song>(gapMs: number, songs: T[]): T | null {
  let best: T | null = null;
  let bestCost = endingCost(gapMs, 0); // adding nothing

  // Returns true once an ending is close enough to stop looking.
  function consider(first: T, musicMs: number): boolean {
    const cost = endingCost(gapMs, musicMs);
    if (cost < bestCost) {
      best = first;
      bestCost = cost;
    }
    return bestCost <= GOOD_ENOUGH_MS;
  }

  if (bestCost <= GOOD_ENOUGH_MS) return null;

  for (const a of songs) {
    if (consider(a, a.duration_ms)) return best;
  }
  for (let i = 0; i < songs.length; i++) {
    for (let j = i + 1; j < songs.length; j++) {
      if (consider(songs[i], songs[i].duration_ms + songs[j].duration_ms)) return best;
    }
  }
  const few = songs.slice(0, TRIPLE_SAMPLE);
  for (let i = 0; i < few.length; i++) {
    for (let j = i + 1; j < few.length; j++) {
      const two = few[i].duration_ms + few[j].duration_ms;
      for (let k = j + 1; k < few.length; k++) {
        if (consider(few[i], two + few[k].duration_ms)) return best;
      }
    }
  }
  return best;
}

/** Songs not used yet. Once they've all been used, allow all but the last one. */
function available<T extends Song>(pool: T[], played: string[]): T[] {
  const usable = pool.filter((s) => s.duration_ms > 0);
  const used = new Set(played);
  const fresh = usable.filter((s) => !used.has(s.uri));
  if (fresh.length > 0) return fresh;
  const notLast = usable.filter((s) => s.uri !== played.at(-1));
  return notLast.length > 0 ? notLast : usable; // a one-song playlist repeats
}

/** Fisher-Yates shuffle, on a copy so the caller's list is left alone. */
function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
