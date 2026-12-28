import { NextResponse } from "next/server";
import { stopDj } from "@/app/drive/util/dj";
import { removeCook } from "@/app/spotify/util/cook";
import { clearTokens } from "@/app/spotify/util/tokenStore";

// Cookies the Spotify routes set in this browser: the one-use state from a
// login that may never have finished, and the token cookies from before the
// tokens moved to the token store (cleared so none are left behind).
const SPOTIFY_COOKIES = ["spotify_state", "access", "refresh"];

/**
 * POST /spotify/api/logout
 * Disconnects SpotiDrive from Spotify by deleting the saved tokens.
 * Always succeeds (logging out twice is fine) and answers 204 No Content.
 *
 * Spotify has no API to revoke a token: to remove the app's access fully,
 * the user also removes it at spotify.com/account/apps.
 */
export async function POST() {
  stopDj("Disconnected from Spotify");
  await clearTokens();
  for (const name of SPOTIFY_COOKIES) {
    await removeCook(name);
  }
  // 204 = done, nothing to send back. A 204 must not have a body, hence null.
  return new NextResponse(null, { status: 204 });
}
