// /drive/api/music: the app's remote control for the user's drive DJ.
// GET    -> what it's doing
// POST   { playlistId, name, mode, start, picks, favourites } -> start (or switch).
//        mode is "shuffle", "order" (from the song `start`) or "pick" (`picks`);
//        songs are given as Spotify uris
// PATCH  { ending, justThisTrip } -> choose what happens on arrival. It's remembered
//        for next time, unless it's just for this trip
// DELETE -> stop, and pause Spotify. Songs already in Spotify's queue stay there.
import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { currentDrive, djStatus, setDjEnding, startDj, stopMusic } from "@/app/drive/util/dj";
import { isEnding, readEnding, saveEnding } from "@/app/drive/util/endingChoice";
import { makePlan } from "@/app/drive/util/plan";
import { isSpotifyId, playlistTracks } from "@/app/spotify/util/playlistTracks";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem } from "@/app/spotify/util/respond";

async function status(userId: string, code = 200) {
  // While it's running, the trip's own ending counts, not the remembered one.
  return NextResponse.json({ ending: await readEnding(userId), ...djStatus(userId) }, { status: code });
}

export const GET = withUser((user) => status(user.id));

export const POST = withUser(async (user, request) => {
  const body = await request.json().catch(() => null);
  const id = body?.playlistId;
  if (typeof id !== "string" || !isSpotifyId(id)) {
    return problem("bad_input", "playlistId must be 22 letters or digits");
  }

  const drive = await currentDrive(user.id, false);
  if (!drive || drive.arrived) {
    return NextResponse.json({ error: "Create a trip first, then start the music" }, { status: 409 });
  }

  const token = await RefreshToken(user.id);
  if (token === undefined) return problem("not_logged_in");

  const result = await playlistTracks(id, token);
  if ("failure" in result) return result.failure;
  if (result.tracks.length === 0) return problem("bad_input", "That playlist has no playable songs");

  const songs = result.tracks.map(({ uri, name, duration_ms }) => ({ uri, name, duration_ms }));
  const plan = makePlan(songs, body);
  if ("error" in plan) return problem("bad_input", plan.error);

  startDj(
    user.id,
    typeof body.name === "string" ? body.name.slice(0, 200) : "Playlist",
    songs,
    plan,
    await readEnding(user.id),
    drive.tripId,
  );
  return status(user.id, 201);
});

export const PATCH = withUser(async (user, request) => {
  const body = await request.json().catch(() => null);
  const ending = body?.ending;
  if (!isEnding(ending)) return problem("bad_input", "Unknown ending");
  if (body.justThisTrip !== true) await saveEnding(user.id, ending);
  setDjEnding(user.id, ending); // takes effect at once, even mid-drive
  return status(user.id);
});

export const DELETE = withUser(async (user) => {
  const paused = await stopMusic(user.id);
  return NextResponse.json({ ending: await readEnding(user.id), ...djStatus(user.id), paused });
});
