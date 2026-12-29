import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";
import { toTrackSummary, type SpotifyTrack } from "@/app/spotify/util/types";

export const GET = withUser(async (user, request) => {
  const Artist = request.nextUrl.searchParams.get("artist");
  const Track = request.nextUrl.searchParams.get("track");

  if (Track === null || Artist === null) {
    return problem("bad_input");
  }

  const token = await RefreshToken(user.id);
  if (token === undefined) {
    return problem("not_logged_in");
  }

  const qParams = new URLSearchParams({
    q: "track:" + Track + " artist:" + Artist,
    type: "track",
    market: "CA",
    limit: "10",
    offset: "0",
  });

  const query = qParams.toString();

  const data = await fetch("https://api.spotify.com/v1/search?" + query, {
    headers: {
      Authorization: "Bearer " + token,
    },
  });

  if (!data.ok) {
    return fromSpotify(data);
  }

  const reply: { tracks: { items: SpotifyTrack[] } } = await data.json();
  const payload = reply.tracks.items.map(toTrackSummary);

  return NextResponse.json(payload, { status: 200 });
});
