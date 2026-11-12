import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const cookiestore = await cookies();
  const access = cookiestore.get("access");

  const response = await fetch(
    "https://api.spotify.com/v1/me/player/currently-playing",
    {
      headers: {
        Authorization: "Bearer " + access?.value,
      },
    },
  );

  const data = await response.json();
  const finalrep = NextResponse.json(data, {status:200})
  return finalrep;
}
