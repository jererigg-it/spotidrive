// GET /google/api/trip/{id}   (id may be "latest")
// Pulls the trip from Google, appends a new ETA snapshot if it changed, and
// returns the immutable baseline, the latest estimate and the full history.
import { NextResponse } from "next/server";
import { isTripId, remainingNow } from "@/app/google/util/eta";
import { errorResponse } from "@/app/google/util/navconnect";
import { pollerStatus } from "@/app/google/util/poller";
import { latestTripId } from "@/app/google/util/tripStore";
import { publicView, refreshTrip } from "@/app/google/util/trips";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: raw } = await params;
  const id = raw === "latest" ? await latestTripId() : raw;
  if (!id) return NextResponse.json({ error: "No trips yet" }, { status: 404 });
  if (!isTripId(id)) {
    return NextResponse.json({ error: "Invalid trip id" }, { status: 400 });
  }
  try {
    const rec = await refreshTrip(id);
    if (!rec) return NextResponse.json({ error: "Unknown trip" }, { status: 404 });
    const latest = rec.events.at(-1);
    const remainingSeconds =
      rec.lastState === "ARRIVED" ? 0 : latest ? remainingNow(latest, new Date()) : null;
    return NextResponse.json({ ...publicView(rec), remainingSeconds, polling: pollerStatus(id) });
  } catch (e) {
    return errorResponse(e);
  }
}
