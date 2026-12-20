import { NextResponse } from "next/server";
import { removeCook } from "@/app/spotify/util/cook";

// Every cookie the Spotify routes set: the two tokens, plus the one-use
// state from a login that may have been started but never finished.
const SPOTIFY_COOKIES = ["access", "refresh", "spotify_state"];

/**
 * POST /spotify/api/logout
 * Disconnects SpotiDrive from Spotify by deleting the token cookies.
 * Always succeeds (logging out twice is fine) and answers 204 No Content.
 *
 * Spotify has no API to revoke a token: to remove the app's access fully,
 * the user also removes it at spotify.com/account/apps.
 */
export async function POST() {
  for (const name of SPOTIFY_COOKIES) {
    await removeCook(name);
  }
  // 204 = done, nothing to send back. A 204 must not have a body, hence null.
  return new NextResponse(null, { status: 204 });
}
