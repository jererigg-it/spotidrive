import { cookies } from "next/headers";
import { clientID, clientSecret } from "@/../secret/details";
import { registerCook } from "@/app/spotify/util/cook";
import { curDate } from "@/app/spotify/util/currDate";

export async function RefreshToken() {
  const expire = curDate(6);
  const cookieHold = await cookies();
  const accessToken = cookieHold.get("access");
  if(accessToken!==undefined){
    return accessToken.value;
  }

  const refreshToken = cookieHold.get("refresh");
  const url = "https://accounts.spotify.com/api/token";

  if (refreshToken === undefined) {
    return;
  }

  const bodyParams = new URLSearchParams({
    refresh_token: refreshToken.value,
    grant_type: "refresh_token",
  });

  const payload = {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization:
        "Basic " +
        Buffer.from(clientID + ":" + clientSecret).toString("base64"),
    },
    body: bodyParams,
  };

  const data = await fetch(url, payload);
  const reply = await data.json();

  if (data.ok) {
    await registerCook(
      "access",
      reply.access_token,
      undefined,
      reply.expires_in,
    );
    if (reply.refresh_token !== undefined) {
      await registerCook("refresh", reply.refresh_token, expire, undefined);
    }
    return reply.access_token;
  }

  console.log(reply.error);
}
