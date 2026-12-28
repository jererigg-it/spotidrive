// Turns what the app sends into the songs to play first and the favourites to
// end on. Only songs that are really in the playlist are used.
import type { Plan, Song } from "./songPicker";

/** More than anyone could play on one drive; stops silly requests. */
const MAX_CHOSEN = 200;

type Request = { mode?: unknown; start?: unknown; picks?: unknown; favourites?: unknown };

export function makePlan<T extends Song>(songs: T[], body: Request): Plan<T> | { error: string } {
  const byUri = new Map(songs.map((s) => [s.uri, s]));

  function chosen(value: unknown): T[] {
    if (!Array.isArray(value)) return [];
    const uris = new Set(value.filter((uri) => typeof uri === "string"));
    return [...uris].slice(0, MAX_CHOSEN).flatMap((uri) => byUri.get(uri) ?? []);
  }

  const last = chosen(body.favourites);
  switch (body.mode ?? "shuffle") {
    case "shuffle":
      return { first: [], last };
    case "order": {
      const start = songs.findIndex((s) => s.uri === body.start);
      if (start < 0) return { error: "Choose a song to start from" };
      return { first: songs.slice(start), last };
    }
    case "pick": {
      const first = chosen(body.picks);
      if (first.length + last.length === 0) return { error: "Pick at least one song" };
      return { first, last };
    }
    default:
      return { error: "Unknown mode" };
  }
}
