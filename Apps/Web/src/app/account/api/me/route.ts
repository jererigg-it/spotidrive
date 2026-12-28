// GET    /account/api/me -> { name, spotify }: who this phone is signed in as,
//        and whether they've connected Spotify
// DELETE /account/api/me -> signs this phone out. The user and their data stay.
import { NextResponse } from "next/server";
import { signOut } from "@/app/account/util/accounts";
import { keyFrom, withUser } from "@/app/account/util/withUser";
import { readTokens } from "@/app/spotify/util/tokenStore";

export const GET = withUser(async (user) =>
  NextResponse.json({ name: user.name, spotify: (await readTokens(user.id)) !== null }),
);

export const DELETE = withUser(async (_user, request) => {
  signOut(keyFrom(request));
  return new NextResponse(null, { status: 204 });
});
