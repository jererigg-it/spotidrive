import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { isSpotifyId, playlistTracks } from "@/app/spotify/util/playlistTracks";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem } from "@/app/spotify/util/respond";

interface RouteProps {
  params: Promise<{ id: string }>;
}

export const GET = withUser(async (user, _request, ctx: RouteProps) => {
  const { id } = await ctx.params;
  if (!isSpotifyId(id)) {
    return problem("bad_input", "Playlist id must be 22 letters or digits");
  }

  const token = await RefreshToken(user.id);
  if (token === undefined) {
    return problem("not_logged_in");
  }

  const result = await playlistTracks(id, token);
  if ("failure" in result) {
    return result.failure;
  }
  return NextResponse.json(result.tracks, { status: 200 });
});
