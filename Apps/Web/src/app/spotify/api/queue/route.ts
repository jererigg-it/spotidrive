import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { songAdded } from "@/app/drive/util/dj";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";

// The body can hold the song's { name, duration_ms }, so the DJ recognises it.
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

  const song = await request.json().catch(() => null);
  songAdded(user.id, {
    uri: TrackURI,
    name: typeof song?.name === "string" ? song.name.slice(0, 300) : "The song you added",
    duration_ms: Number.isFinite(song?.duration_ms) ? song.duration_ms : 0,
  });
  return new NextResponse(null, { status: 204 });
});
