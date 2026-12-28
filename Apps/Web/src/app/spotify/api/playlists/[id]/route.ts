import { NextRequest, NextResponse } from "next/server";
import { isSpotifyId, playlistTracks } from "@/app/spotify/util/playlistTracks";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem } from "@/app/spotify/util/respond";

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, ctx: RouteProps) {
  const { id } = await ctx.params;
  if (!isSpotifyId(id)) {
    return problem("bad_input", "Playlist id must be 22 letters or digits");
  }

  const token = await RefreshToken();
  if (token === undefined) {
    return problem("not_logged_in");
  }

  const result = await playlistTracks(id, token);
  if ("failure" in result) {
    return result.failure;
  }
  return NextResponse.json(result.tracks, { status: 200 });
}
