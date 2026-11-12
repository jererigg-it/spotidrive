import { NextRequest, NextResponse } from "next/server";
import { RefreshToken } from "@/app/spotify//util/refresher";

export async function GET(request: NextRequest) {
  const token = await RefreshToken();
  if (token === undefined) {
    return NextResponse.json(
      { error: "¯\\_(ツ)_/¯, you might be cooked" },
      { status: 400 },
    );
  }

  const data = await fetch(
    "https://api.spotify.com/v1/me/player/currently-playing",
    {
      headers: {
        Authorization: "Bearer " + token,
      },
    },
  );
  if (data.status === 200) {
    const reply = await data.json();
    const finalrep = NextResponse.json(reply, { status: 200 });
    return finalrep;
  } else if (data.status === 204) {
    return NextResponse.json({ error: "No Music Playing" }, { status: 204 });
  } else {
    return NextResponse.json(
      { error: "¯\\_(ツ)_/¯, you might be cooked" },
      { status: 400 },
    );
  }
}
