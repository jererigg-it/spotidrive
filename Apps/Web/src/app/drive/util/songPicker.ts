// Chooses the next song so the music ends just after the drive does.
// Pure logic: no Spotify, Google or clock in here, so it can be tested anywhere.
//
// Jerry's rules (28 Dec 2026):
// - One song at a time, because Spotify can't remove a song from the queue.
// - Favourites always come last, however long the drive turns out to be.
//   Shuffled songs fill the time before them.
// - Never finish early if it can be helped. Up to a minute late is fine.

export type Song = { uri: string; duration_ms: number };

/** What the listener chose. Anything not listed is only used to fill gaps. */
export type Plan<T extends Song = Song> = {
  /** Played first, in this order: a run of the playlist, or hand-picked songs. */
  first: T[];
  /** Favourites, kept for the end of the drive, in this order. */
  last: T[];
};
export const SHUFFLE: Plan<never> = { first: [], last: [] };

/** Aim for this long after arriving, so small errors don't end up early. */
export const TARGET_LATE_MS = 10_000;
/** Still a good ending, up to this long after arriving. */
export const LATE_OK_MS = 60_000;
/** A second of silence before arriving is this many times worse than one late. */
const EARLY_PENALTY = 4;
/** Any ending this close to the target will do; keeps the last songs varied. */
const GOOD_ENOUGH_MS = 10_000;
/** With more room than this many average songs, there's no need to be exact yet. */
const FAR_SONGS = 2.5;
/** Three-song endings are only searched among this many songs, for speed. */
const TRIPLE_SAMPLE = 100;
/** How many of the chosen songs to look at when one doesn't fit. */
const LOOK_AHEAD = 5;
/** How many favourites to choose between when they can't all fit. */
const MAX_FAVOURITES = 12;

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
  plan: Plan<T> = SHUFFLE,
): T | null {
  const used = new Set(played);
  const favourites = new Set(plan.last.map((s) => s.uri));
  const last = plan.last.filter((s) => !used.has(s.uri));
  const first = plan.first.filter((s) => !used.has(s.uri) && !favourites.has(s.uri));
  const fillers = shuffle(available(pool.filter((s) => !favourites.has(s.uri)), played), random);

  // The favourites' time is set aside; everything before them shares the rest.
  const room = gapMs - total(last);

  if (room < -LATE_OK_MS) return someFavourites(gapMs, last, fillers);

  const usual = average(fillers.length > 0 ? fillers : pool);
  for (const song of first.slice(0, LOOK_AHEAD)) {
    const after = room - song.duration_ms;
    if (after >= usual * FAR_SONGS) return song;
    const rest = bestFill(after, fillers.filter((s) => s.uri !== song.uri));
    if (landsWell(after, rest.ms)) return song;
  }

  if (room > usual * FAR_SONGS) {
    const roomy = fillers.find((s) => room - s.duration_ms >= usual);
    if (roomy) return roomy;
  }
  return bestFill(room, fillers).song ?? last[0] ?? repeatFavourite(gapMs, pool, played, fillers);
}

/** How bad it is to fill `gapMs` with `musicMs` of songs. 0 is perfect. */
export function endingCost(gapMs: number, musicMs: number): number {
  const lateMs = musicMs - gapMs;
  if (lateMs < 0) return TARGET_LATE_MS - lateMs * EARLY_PENALTY;
  return Math.abs(lateMs - TARGET_LATE_MS);
}

function landsWell(gapMs: number, musicMs: number): boolean {
  const lateMs = musicMs - gapMs;
  return lateMs >= 0 && lateMs <= LATE_OK_MS;
}

type Fill<T> = { song: T | null; ms: number; cost: number };

/**
 * Tries adding nothing, then every 1, 2 and 3 songs, and returns the first song
 * of the best way to fill the gap. Only that song gets queued: the rest is
 * worked out again next time, with a newer estimate.
 */
function bestFill<T extends Song>(gapMs: number, songs: T[]): Fill<T> {
  const best: Fill<T> = { song: null, ms: 0, cost: endingCost(gapMs, 0) };

  // Returns true once an ending is close enough to stop looking.
  function consider(song: T, ms: number): boolean {
    const cost = endingCost(gapMs, ms);
    if (cost < best.cost) Object.assign(best, { song, ms, cost });
    return best.cost <= GOOD_ENOUGH_MS;
  }

  if (best.cost <= GOOD_ENOUGH_MS || gapMs <= 0) return best;
  for (const a of songs) {
    if (consider(a, a.duration_ms)) return best;
  }

  // More songs can only help if the shortest ones would still fit.
  const shortest = songs.reduce((min, s) => Math.min(min, s.duration_ms), Infinity);
  if (shortest * 2 > gapMs + LATE_OK_MS) return best;
  for (let i = 0; i < songs.length; i++) {
    for (let j = i + 1; j < songs.length; j++) {
      if (consider(songs[i], songs[i].duration_ms + songs[j].duration_ms)) return best;
    }
  }

  if (shortest * 3 > gapMs + LATE_OK_MS) return best;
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

/** The drive is too short for every favourite: play as many as land well. */
function someFavourites<T extends Song>(gapMs: number, last: T[], fillers: T[]): T | null {
  // Plenty of time yet, so start on them and decide which to drop later.
  if (gapMs > average(last) * FAR_SONGS) return last[0];

  let best: { song: T | null; cost: number } | null = null;
  for (const some of choices(last.slice(0, MAX_FAVOURITES))) {
    const room = gapMs - total(some);
    if (room < -LATE_OK_MS && best) continue; // too long, and there's another option
    const fill = bestFill(room, fillers);
    const song = fill.song ?? some[0] ?? null;
    // Biggest groups come first, so the first good ending has the most favourites.
    if (landsWell(room, fill.ms)) return song;
    if (!best || fill.cost < best.cost) best = { song, cost: fill.cost };
  }
  return best?.song ?? null;
}

/** Every group of 3, then 2, then 1, then none of these songs, in order. */
function choices<T>(songs: T[]): T[][] {
  const groups: T[][][] = [[[]], [], [], []];
  for (const song of songs) {
    for (let size = 3; size >= 1; size--) {
      groups[size].push(...groups[size - 1].map((group) => [...group, song]));
    }
  }
  return groups.reverse().flat();
}

/** Every song is a favourite and they've all played, but the drive goes on. */
function repeatFavourite<T extends Song>(gapMs: number, pool: T[], played: string[], fillers: T[]) {
  return fillers.length > 0 ? null : bestFill(gapMs, available(pool, played)).song;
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

function total(songs: Song[]): number {
  return songs.reduce((sum, s) => sum + s.duration_ms, 0);
}

function average(songs: Song[]): number {
  return songs.length > 0 ? total(songs) / songs.length : 0;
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
