import { NextRequest, NextResponse } from "next/server";
import { RefreshToken } from "@/app/spotify//util/refresher";


export async function GET(request: NextRequest) {
  const token = await RefreshToken();
  const TrackURI = request.nextUrl.searchParams.get("track");

  if (TrackURI !== null) {
    if (token === undefined) {
      return NextResponse.json(
        { error: "¯\\_(ツ)_/¯, you might be cooked" },
        { status: 400 },
      );
    }
    const params = new URLSearchParams({
      uri: TrackURI,
    });

    const query = params.toString();

    const data = await fetch(
      "https://api.spotify.com/v1/me/player/queue?" + query,
      {
        headers: {
          Authorization: "Bearer " + token,
        },
        method: "POST",
      },
    );
    console.log("test");
    console.log(data.status);

    if (data.ok) {
      console.log("queued");
      return new NextResponse(null, {
        status: 204,
        statusText: "Good stuff man",
      });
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
