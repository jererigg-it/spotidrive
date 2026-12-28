// Works out which chosen songs fit the drive right now, for the "Use for this
// drive" screen. It's a preview: the DJ decides again before every song.
import type { DriveMode } from "./api";

type Song = { uri: string; duration_ms: number };
type Choice = {
  mode: DriveMode;
  start: string | null;
  picks: string[];
  favourites: string[];
  /** Time to fill, or null if it isn't known yet. */
  roomMs: number | null;
  /** How far songs fade into each other, which shortens each one. */
  overlapMs?: number;
};
export type SongRole = "chosen" | "favourite" | "left out";

/** The DJ allows the music to end up to this long after arriving. */
const LATE_OK_MS = 60_000;

export function planPreview(allSongs: Song[], c: Choice) {
  const overlapMs = c.overlapMs ?? 0;
  const songs = allSongs.map((s) => ({
    uri: s.uri,
    duration_ms: Math.max(0, s.duration_ms - overlapMs),
  }));
  const byUri = new Map(songs.map((s) => [s.uri, s]));
  const starred = new Set(c.favourites);
  const roles = new Map<string, SongRole>();
  const limit = (c.roomMs ?? Infinity) + LATE_OK_MS;
  let leftOut = 0;

  // Favourites get their time first, because they play whatever happens.
  let favouriteMs = 0;
  for (const uri of c.favourites) {
    const ms = byUri.get(uri)?.duration_ms ?? 0;
    const fits = favouriteMs + ms <= limit;
    if (fits) favouriteMs += ms;
    else leftOut++;
    roles.set(uri, fits ? "favourite" : "left out");
  }

  // Then the chosen songs, in order, until one doesn't fit.
  const from = c.mode === "order" ? songs.findIndex((s) => s.uri === c.start) : -1;
  const wanted =
    c.mode === "pick"
      ? c.picks.flatMap((uri) => byUri.get(uri) ?? [])
      : from >= 0
        ? songs.slice(from)
        : [];
  let chosenMs = 0;
  let full = false;
  for (const song of wanted) {
    if (starred.has(song.uri)) continue;
    full ||= favouriteMs + chosenMs + song.duration_ms > limit;
    if (!full) {
      chosenMs += song.duration_ms;
      roles.set(song.uri, "chosen");
    } else if (c.mode === "pick") {
      leftOut++;
      roles.set(song.uri, "left out");
    } else {
      break; // the rest of the playlist simply isn't reached
    }
  }

  const shuffleMs = Math.max(0, (c.roomMs ?? 0) - chosenMs - favouriteMs);
  return { roles, chosenMs, favouriteMs, shuffleMs, leftOut };
}
