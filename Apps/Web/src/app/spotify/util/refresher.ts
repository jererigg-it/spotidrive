import { cookies } from "next/headers";
import { clientID, clientSecret } from "@/../secret/details";
import { registerCook, removeCook } from "@/app/spotify/util/cook";
import { curDate } from "@/app/spotify/util/currDate";

/**
 * Returns a usable access token, refreshing it if the access cookie has
 * expired. Returns undefined when the user has to log in again: no refresh
 * token, or Spotify refused it (revoked / expired / app access removed).
 */
export async function RefreshToken(): Promise<string | undefined> {
  const cookieHold = await cookies();
  const accessToken = cookieHold.get("access");
  if (accessToken !== undefined) {
    return accessToken.value;
  }

  const refreshToken = cookieHold.get("refresh");
  if (refreshToken === undefined) {
    return undefined;
  }

  const data = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization:
        "Basic " + Buffer.from(clientID + ":" + clientSecret).toString("base64"),
    },
    body: new URLSearchParams({
      refresh_token: refreshToken.value,
      grant_type: "refresh_token",
    }),
  });

  if (!data.ok) {
    const reply = await data.json().catch(() => ({}));
    // invalid_grant = the refresh token is dead; drop it so we stop retrying
    // it on every request. Other failures (Spotify down) keep it for next time.
    if (reply.error === "invalid_grant") {
      await removeCook("refresh");
    }
    console.warn("[spotify] token refresh failed:", data.status, reply.error ?? "");
    return undefined;
  }

  const reply = await data.json();
  await registerCook("access", reply.access_token, undefined, reply.expires_in);
  // Re-set the refresh cookie on every refresh so its 6-month expiry slides
  // forward while the app is in use; otherwise it would end 6 months after
  // login no matter how often it's used. Spotify sometimes rotates the
  // refresh token: keep the new one if sent, else the one we already have.
  const nextRefresh: string = reply.refresh_token ?? refreshToken.value;
  await registerCook("refresh", nextRefresh, curDate(6), undefined);
  return reply.access_token;
}
