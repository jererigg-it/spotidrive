import { NextRequest, NextResponse } from "next/server";
import { clientID, redirectLink, clientSecret } from "@/../secret/details";
import { registerCook } from "@/app/spotify/util/cook";
import { curDate } from "@/app/spotify/util/currDate";

export async function GET(request: NextRequest) {
  const expire = curDate(6);
  const Rcode = request.nextUrl.searchParams.get("code");
  const Rstate = request.nextUrl.searchParams.get("state");

  if (Rcode !== null && Rstate !== null) {
    const bodyParams = new URLSearchParams({
      code: Rcode,
      redirect_uri: redirectLink,
      grant_type: "authorization_code",
    });

    const data = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        Authorization:
          "Basic " +
          Buffer.from(clientID + ":" + clientSecret).toString("base64"),
      },
      body: bodyParams,
    });

    const reply = await data.json();
    const finalRep = NextResponse.json(reply, { status: 200 });

    await registerCook(
      "access",
      reply.access_token,
      undefined,
      reply.expires_in,
    );
    await registerCook("refresh", reply.refresh_token, expire, undefined);

    return finalRep;
  }

  return NextResponse.json(
    { error: "¯\\_(ツ)_/¯, you might be cooked" },
    { status: 400 },
  );
}
