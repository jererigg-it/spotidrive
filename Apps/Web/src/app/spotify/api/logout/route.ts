import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { stopDj } from "@/app/drive/util/dj";
import { clearTokens } from "@/app/spotify/util/tokenStore";

/**
 * POST /spotify/api/logout
 * Disconnects this user from Spotify by deleting their saved tokens.
 * Always succeeds (disconnecting twice is fine) and answers 204 No Content.
 *
 * Spotify has no API to revoke a token: to remove the app's access fully,
 * the user also removes it at spotify.com/account/apps.
 */
export const POST = withUser(async (user) => {
  stopDj(user.id, "Disconnected from Spotify");
  await clearTokens(user.id);
  // 204 = done, nothing to send back. A 204 must not have a body, hence null.
  return new NextResponse(null, { status: 204 });
});
