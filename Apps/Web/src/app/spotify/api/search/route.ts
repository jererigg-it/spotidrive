import { NextRequest, NextResponse } from "next/server";
import { RefreshToken } from "@/app/spotify//util/refresher";


export async function GET(request: NextRequest) {
  const token = await RefreshToken();
  const Artist = request.nextUrl.searchParams.get("artist");
  const Track = request.nextUrl.searchParams.get("track");

  if (Track !== null && Artist !== null) {
    if (token === undefined) {
      return NextResponse.json(
        { error: "¯\\_(ツ)_/¯, you might be cooked" },
        { status: 400 },
      );
    }

    const qParams = new URLSearchParams({
      q: "track:" + Track + " artist:" + Artist,
      type: "track",
      market: "CA",
      limit: "10",
      offset: "0",
    });

    const query = qParams.toString();

    const data = await fetch("https://api.spotify.com/v1/search?" + query, {
      headers: {
        Authorization: "Bearer " + token,
      },
    });
    if (data.status === 200) {
      const reply = await data.json();
      const payload = reply.tracks.items.map((item: any) => ({
        name: item.name,
        uri: item.uri,
        album: item.album.name,
        img: item.album.images[2]?.url,
        artist: item.artists[0].name
      }));

      const finalrep = NextResponse.json(payload, { status: 200 });
      return finalrep;
    } else if (data.status === 204) {
      return NextResponse.json({ error: "Track Not Found" }, { status: 204 });
    } else {
      return NextResponse.json(
        { error: "¯\\_(ツ)_/¯, you might be cooked" },
        { status: 400 },
      );
    }
  }

  return NextResponse.json(
    { error: "¯\\_(ツ)_/¯, you might be cooked" },
    { status: 400 },
  );
}
