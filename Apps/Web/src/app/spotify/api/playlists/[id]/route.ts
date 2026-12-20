import { NextRequest, NextResponse } from "next/server";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";
import {
  SpotifyPage,
  SpotifyPlaylistItem,
  toTrackSummary,
} from "@/app/spotify/util/types";

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, ctx: RouteProps) {
  const { id } = await ctx.params;
  if (!SPOTIFY_ID.test(id)) {
    return problem("bad_input", "Playlist id must be 22 letters or digits");
  }

  const token = await RefreshToken();
  if (token === undefined) {
    return problem("not_logged_in");
  }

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
      return fromSpotify(data);
    }
    const page: SpotifyPage<SpotifyPlaylistItem> = await data.json();
    all.push(...page.items);
    url = page.next;
    pages++;
  }

  const payload = all
    .filter((entry) => !entry.is_local)
    .map((entry) => entry.item)
    .filter((item) => item?.type === "track")
    .map(toTrackSummary);

  return NextResponse.json(payload, { status: 200 });
}
