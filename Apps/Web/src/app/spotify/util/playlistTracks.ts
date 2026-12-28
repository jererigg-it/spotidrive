import { fromSpotify } from "@/app/spotify/util/respond";
import {
  SpotifyPage,
  SpotifyPlaylistItem,
  TrackSummary,
  toTrackSummary,
} from "@/app/spotify/util/types";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;

export function isSpotifyId(id: string): boolean {
  return SPOTIFY_ID.test(id);
}

/**
 * Every playable track in a playlist (local files and podcasts are left out).
 * Used by the playlist route and by the drive DJ. On failure it returns the
 * response to send, so both give the app the same error.
 */
export async function playlistTracks(
  id: string,
  token: string,
): Promise<{ tracks: TrackSummary[] } | { failure: Response }> {
  const all: SpotifyPlaylistItem[] = [];
  let url: string | null =
    "https://api.spotify.com/v1/playlists/" + id + "/items?limit=" + PAGE_SIZE;
  let pages = 0;

  while (url !== null && pages < MAX_PAGES) {
    const data = await fetch(url, {
      headers: {
        Authorization: "Bearer " + token,
      },
    });

    if (!data.ok) {
      return { failure: await fromSpotify(data) };
    }
    const page: SpotifyPage<SpotifyPlaylistItem> = await data.json();
    all.push(...page.items);
    url = page.next;
    pages++;
  }

  const tracks = all
    .filter((entry) => !entry.is_local)
    .map((entry) => entry.item)
    .filter((item) => item?.type === "track")
    .map(toTrackSummary);
  return { tracks };
}
