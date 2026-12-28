// GET /drive/api/room -> { trip, roomMs }: how much music still fits this drive,
// counted from the end of the song that's playing now.
import { connection, NextResponse } from "next/server";
import { roomLeft } from "@/app/drive/util/dj";

export async function GET() {
  await connection(); // always answer live, never from a pre-built page
  return NextResponse.json(await roomLeft());
}
