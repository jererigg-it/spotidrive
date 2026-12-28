import { NextResponse } from "next/server";
import { clientID, redirectLink, clientSecret } from "@/../secret/details";
import { withUser } from "@/app/account/util/withUser";
import { finishLogin } from "@/app/spotify/util/loginState";
import { saveTokens } from "@/app/spotify/util/tokenStore";
import { problem, fromSpotify } from "@/app/spotify/util/respond";

/**
 * POST /spotify/api/callback { code, state }
 * The app passes on what Spotify sent it, and the server swaps the code for
 * tokens. The app never sees the tokens or the client secret.
 */
export const POST = withUser(async (user, request) => {
  const body = await request.json().catch(() => null);
  const code = body?.code;
  const state = body?.state;
  if (typeof code !== "string" || typeof state !== "string") {
    return problem("bad_input", "Missing code or state from Spotify");
  }

  // Must be a login this same user started. One use only.
  if (!finishLogin(user.id, state)) {
    return problem("bad_input", "This Spotify login has expired. Tap Connect Spotify again.");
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
  // expires_in is in seconds; Date.now() is ms.
  await saveTokens(user.id, {
    access: reply.access_token,
    refresh: reply.refresh_token,
    expiresAt: Date.now() + reply.expires_in * 1000,
  });

  // Don't send the tokens back: they live in the token store now.
  return new NextResponse(null, { status: 204 });
});
