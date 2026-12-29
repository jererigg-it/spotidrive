import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { RefreshToken } from "@/app/spotify/util/refresher";
import { problem, fromSpotify } from "@/app/spotify/util/respond";

export const GET = withUser(async (user) => {
  const token = await RefreshToken(user.id);
  if (token === undefined) {
    return problem("not_logged_in");
  }

  const data = await fetch(
    "https://api.spotify.com/v1/me/player/currently-playing",
    {
      headers: {
        Authorization: "Bearer " + token,
      },
    },
  );

  if (data.status === 204) {
    return problem("nothing_playing");
  }
  if (!data.ok) {
    return fromSpotify(data);
  }

  const reply = await data.json();
  return NextResponse.json(reply, { status: 200 });
});
