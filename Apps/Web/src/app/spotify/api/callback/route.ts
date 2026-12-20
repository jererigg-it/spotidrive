import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clientID, redirectLink, clientSecret } from "@/../secret/details";
import { removeCook } from "@/app/spotify/util/cook";
import { saveTokens } from "@/app/spotify/util/tokenStore";
import { problem, fromSpotify } from "@/app/spotify/util/respond";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  // The user pressed "Cancel" on Spotify's consent page (?error=access_denied).
  const denied = params.get("error");
  if (denied !== null) {
    return problem("not_logged_in", "Spotify login was cancelled: " + denied);
  }

  const code = params.get("code");
  const state = params.get("state");
  if (code === null || state === null) {
    return problem("bad_input", "Missing code or state from Spotify");
  }

  // The state must match the one /login saved, so a login started somewhere
  // else can't be completed in this browser. One use only.
  const saved = (await cookies()).get("spotify_state")?.value;
  await removeCook("spotify_state");
  if (saved === undefined || saved !== state) {
    return problem("bad_input", "Login state didn't match; start again at /spotify/api/login");
  }

  const data = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      Authorization:
        "Basic " + Buffer.from(clientID + ":" + clientSecret).toString("base64"),
    },
    body: new URLSearchParams({
      code: code,
      redirect_uri: redirectLink,
      grant_type: "authorization_code",
    }),
  });

  if (!data.ok) {
    return fromSpotify(data);
  }

  const reply = await data.json();
  // Keep the tokens on the backend (not in this browser's cookies), so the
  // phone can use the same login. expires_in is in seconds; Date.now() is ms.
  await saveTokens({
    access: reply.access_token,
    refresh: reply.refresh_token,
    expiresAt: Date.now() + reply.expires_in * 1000,
  });

  // Don't echo the tokens back: they live in the token store now.
  return NextResponse.json(
    { loggedIn: true, scope: reply.scope },
    { status: 200 },
  );
}
