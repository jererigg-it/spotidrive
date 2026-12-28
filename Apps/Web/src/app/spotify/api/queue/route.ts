import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";

// POST: queueing changes playback state, so it must not be a GET
// (browsers, prefetchers and caches may repeat GETs).
export const POST = withUser(async (user, request) => {
  const TrackURI = request.nextUrl.searchParams.get("track");
  if (TrackURI === null) {
    return problem("bad_input");
  }

  const token = await RefreshToken(user.id);
  if (token === undefined) {
    return problem("not_logged_in");
  }

  const params = new URLSearchParams({
    uri: TrackURI,
  });

  const query = params.toString();

  const data = await fetch(
    "https://api.spotify.com/v1/me/player/queue?" + query,
    {
      headers: {
        Authorization: "Bearer " + token,
      },
      method: "POST",
    },
  );

  if (!data.ok) {
    return fromSpotify(data);
  }

  return new NextResponse(null, { status: 204 });
});
