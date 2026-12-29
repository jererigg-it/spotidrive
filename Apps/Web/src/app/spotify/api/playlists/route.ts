import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";
import type {
  PlaylistSummary,
  SpotifyPage,
  SpotifyPlaylist,
} from "@/app/spotify/util/types";

// 50 per page is Spotify's max; 20 pages = up to 1000 playlists per request.
const PAGE_SIZE = 50;
const MAX_PAGES = 20;

/**
 * GET /spotify/api/playlists[?q=name]
 * The user's playlists whose tracks we can actually read (owned or
 * collaborative; dev-mode Spotify returns 403 for followed ones), skipping
 * empty ones. Optional ?q= filters by name, case-insensitive.
 */
export const GET = withUser(async (user, request) => {
  const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";

  const token = await RefreshToken(user.id);
  if (token === undefined) {
    return problem("not_logged_in");
  }
  const headers = { Authorization: "Bearer " + token };

  // Paging: follow `next` until Spotify says there are no more pages.
  const all: SpotifyPlaylist[] = [];
  let url: string | null =
    "https://api.spotify.com/v1/me/playlists?limit=" + PAGE_SIZE;
  let pages = 0;

  while (url !== null && pages < MAX_PAGES) {
    const res = await fetch(url, { headers });
    if (!res.ok) {
      return fromSpotify(res);
    }
    const page: SpotifyPage<SpotifyPlaylist> = await res.json();
    all.push(...page.items);
    url = page.next;
    pages++;
  }

  const payload = all
    .filter(
      (p) =>
        (p.owner.id !== "spotify") &&
        p.items.total > 0 &&
        (q === "" || p.name.toLowerCase().includes(q)),
    )
    .map(
      (p): PlaylistSummary => ({
        id: p.id,
        name: p.name,
        tracks: p.items.total,
        // Largest first, and the app shows a small thumbnail: skip the big one.
        image: (p.images?.[1] ?? p.images?.[0])?.url ?? null,
      }),
    );

  return NextResponse.json(payload, { status: 200 });
});
