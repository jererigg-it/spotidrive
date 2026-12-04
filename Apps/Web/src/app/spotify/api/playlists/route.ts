import { NextRequest, NextResponse } from "next/server";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";
import type {
  PlaylistSummary,
  SpotifyPage,
  SpotifyPlaylist,
  SpotifyUser,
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
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";

  const token = await RefreshToken();
  if (token === undefined) {
    return problem("not_logged_in");
  }
  const headers = { Authorization: "Bearer " + token };

  // Who is logged in? Needed to tell owned playlists from followed ones.
  const meRes = await fetch("https://api.spotify.com/v1/me", { headers });
  if (!meRes.ok) {
    return fromSpotify(meRes);
  }
  const me: SpotifyUser = await meRes.json();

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
        (p.owner.id === me.id || p.collaborative) &&
        p.items.total > 0 &&
        (q === "" || p.name.toLowerCase().includes(q)),
    )
    .map(
      (p): PlaylistSummary => ({
        id: p.id,
        name: p.name,
        tracks: p.items.total,
        image: p.images?.[0]?.url ?? null,
      }),
    );

  return NextResponse.json(payload, { status: 200 });
}
