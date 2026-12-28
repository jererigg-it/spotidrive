import { NextResponse } from "next/server";
import { clientID, redirectLink } from "@/../secret/details";
import { withUser } from "@/app/account/util/withUser";
import { startLogin } from "@/app/spotify/util/loginState";

const SCOPES = [
  "user-modify-playback-state",
  "user-read-currently-playing",
  "streaming",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

/**
 * POST /spotify/api/login -> { url }
 * The Spotify page the app should open. Spotify then sends the user back to
 * the app (redirectLink), which finishes with POST /spotify/api/callback.
 */
export const POST = withUser(async (user) => {
  const url = new URL("https://accounts.spotify.com/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientID,
    scope: SCOPES,
    redirect_uri: redirectLink,
    // Comes back with the login, to check it's the same user finishing it.
    state: startLogin(user.id),
  }).toString();

  return NextResponse.json({ url: url.toString() });
});
