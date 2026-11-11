import { NextRequest, NextResponse } from "next/server";
import { clientID, redirectLink, clientSecret } from "@/../secret/details";

export async function GET(request: NextRequest) {
  const today = new Date();
  today.setMonth(today.getMonth() + 6);
  const expire = new Date(today);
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
    finalRep.cookies.set("access", reply.access_token, {
      maxAge: reply.expires_in,
      httpOnly: true,
      path: "/",
      sameSite: "lax",
    });
    finalRep.cookies.set("refresh", reply.refresh_token, {
      expires: expire,
      httpOnly: true,
      path: "/",
      sameSite: "lax",
    });

    return finalRep;
  }

  return NextResponse.json({ error: "IDKMAN" }, { status: 400 });
}
