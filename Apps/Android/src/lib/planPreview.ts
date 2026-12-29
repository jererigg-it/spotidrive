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

/** A song fits if it starts this long before arriving. It may end after. */
const START_BY_MS = 5_000;

export function planPreview(allSongs: Song[], c: Choice) {
  const overlapMs = c.overlapMs ?? 0;
  const songs = allSongs.map((s) => ({
    uri: s.uri,
    duration_ms: Math.max(0, s.duration_ms - overlapMs),
  }));
  const byUri = new Map(songs.map((s) => [s.uri, s]));
  const starred = new Set(c.favourites);
  const roles = new Map<string, SongRole>();
  const startBy = (c.roomMs ?? Infinity) - START_BY_MS;
  let leftOut = 0;

  // Favourites get their time first, because they play whatever happens.
  let favouriteMs = 0;
  let lastStartsAfterMs = 0; // the favourites before the last one
  for (const uri of c.favourites) {
    const ms = byUri.get(uri)?.duration_ms ?? 0;
    const fits = favouriteMs < startBy;
    if (fits) {
      lastStartsAfterMs = favouriteMs;
      favouriteMs += ms;
    } else leftOut++;
    roles.set(uri, fits ? "favourite" : "left out");
  }

  // Then the chosen songs, in order, while the last one still starts in time.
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
    const before = chosenMs + (favouriteMs > 0 ? song.duration_ms + lastStartsAfterMs : 0);
    full ||= before >= startBy;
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
