// Shapes used by the Spotify routes.
// "Spotify*" types describe only the fields we read from Spotify's JSON.
// Interfaces are compile-time only: they don't check or strip the real data.

/** GET /v1/me */
export interface SpotifyUser {
  id: string;
}

/** One entry of GET /v1/me/playlists -> items[] */
export interface SpotifyPlaylist {
  id: string;
  name: string;
  owner: { id: string };
  collaborative: boolean;
  items: { total: number }; // track count (was "tracks", deprecated)
  images: { url: string }[] | null;
}

export interface SpotifyPlaylistItem {
  is_local:boolean;
  item: SpotifyTrack | null | {type:"episode"}

}

/** A track object (search results, playlist items). */
export interface SpotifyTrack {
  type: "track";
  name: string;
  uri: string;
  duration_ms: number;
  album: { name: string; images: { url: string }[] };
  artists: { name: string }[];
}

/** What search (and later playlist items) return for each track. */
export interface TrackSummary {
  name: string;
  uri: string;
  album: string;
  img: string | null;
  artist: string;
  duration_ms: number; // needed to fit tracks into the drive's time budget
}

/** Turn Spotify's track object into our slim one. */
export function toTrackSummary(t: SpotifyTrack): TrackSummary {
  return {
    name: t.name,
    uri: t.uri,
    album: t.album.name,
    // Album images come largest first; the last one is the smallest thumbnail.
    img: t.album.images.at(-1)?.url ?? null,
    artist: t.artists[0]?.name ?? "Unknown artist",
    duration_ms: t.duration_ms,
  };
}

/** A page of results from any paged Spotify endpoint. */
export interface SpotifyPage<T> {
  items: T[];
  next: string | null; // URL of the next page, null on the last one
  total: number;
}

/** What /spotify/api/playlists returns for each playlist. */
export interface PlaylistSummary {
  id: string;
  name: string;
  tracks: number;
  image: string | null;
}
