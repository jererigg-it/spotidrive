// GET /drive/api/room -> { trip, roomMs }: how much music still fits this
// user's drive, counted from the end of the song that's playing now.
import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { roomLeft } from "@/app/drive/util/dj";

export const GET = withUser(async (user) => NextResponse.json(await roomLeft(user.id)));
