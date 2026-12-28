// /drive/api/music: the app's remote control for the drive DJ.
// GET    -> what it's doing
// POST   { playlistId, name, mode, start, picks, favourites } -> start (or switch).
//        mode is "shuffle", "order" (from the song `start`) or "pick" (`picks`);
//        songs are given as Spotify uris
// PATCH  { ending } -> choose what happens after the last song
// DELETE -> stop queueing. Songs already in Spotify's queue stay there.
import { connection, NextResponse } from "next/server";
import { currentDrive, djStatus, setDjEnding, startDj, stopDj } from "@/app/drive/util/dj";
import { isEnding, readEnding, saveEnding } from "@/app/drive/util/endingChoice";
import { makePlan } from "@/app/drive/util/plan";
import { isSpotifyId, playlistTracks } from "@/app/spotify/util/playlistTracks";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem } from "@/app/spotify/util/respond";

async function status(code = 200) {
  return NextResponse.json({ ...djStatus(), ending: await readEnding() }, { status: code });
}

export async function GET() {
  await connection(); // always answer live, never from a pre-built page
  return status();
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const id = body?.playlistId;
  if (typeof id !== "string" || !isSpotifyId(id)) {
    return problem("bad_input", "playlistId must be 22 letters or digits");
  }

  const drive = await currentDrive(false);
  if (!drive || drive.arrived) {
    return NextResponse.json({ error: "Create a trip first, then start the music" }, { status: 409 });
  }

  const token = await RefreshToken();
  if (token === undefined) return problem("not_logged_in");

  const result = await playlistTracks(id, token);
  if ("failure" in result) return result.failure;
  if (result.tracks.length === 0) return problem("bad_input", "That playlist has no playable songs");

  const songs = result.tracks.map(({ uri, name, duration_ms }) => ({ uri, name, duration_ms }));
  const plan = makePlan(songs, body);
  if ("error" in plan) return problem("bad_input", plan.error);

  startDj(
    typeof body.name === "string" ? body.name.slice(0, 200) : "Playlist",
    songs,
    plan,
    await readEnding(),
    drive.tripId,
  );
  return status(201);
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const ending = body?.ending;
  if (!isEnding(ending)) return problem("bad_input", "Unknown ending");
  await saveEnding(ending);
  setDjEnding(ending); // takes effect at once, even mid-drive
  return status();
}

export async function DELETE() {
  stopDj();
  return status();
}
