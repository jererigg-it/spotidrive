// GET /google/api/trip/{id}   (id may be "latest")
// Pulls the trip from Google, appends a new ETA snapshot if it changed, and
// returns the immutable baseline, the latest estimate and the full history.
// DELETE ends a walking, cycling or transit trip. (Driving ends in Google Maps.)
import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { isTripId, remainingNow } from "@/app/google/util/eta";
import { errorResponse } from "@/app/google/util/navconnect";
import { pollerStatus } from "@/app/google/util/poller";
import { endRouteTrip, latestReading } from "@/app/google/util/routeTrips";
import { ownTripId, readRecord } from "@/app/google/util/tripStore";
import { publicView, refreshTrip } from "@/app/google/util/trips";

type Context = { params: Promise<{ id: string }> };

export const GET = withUser(async (user, _request, { params }: Context) => {
  const { id: raw } = await params;
  if (raw !== "latest" && !isTripId(raw)) {
    return NextResponse.json({ error: "Invalid trip id" }, { status: 400 });
  }
  const id = await ownTripId(user.id, raw);
  if (!id) {
    const error = raw === "latest" ? "No trips yet" : "Unknown trip";
    return NextResponse.json({ error }, { status: 404 });
  }
  try {
    const rec = await refreshTrip(id);
    if (!rec) return NextResponse.json({ error: "Unknown trip" }, { status: 404 });
    const latest = latestReading(rec);
    const remainingSeconds =
      rec.lastState === "ARRIVED" ? 0 : latest ? remainingNow(latest, new Date()) : null;
    return NextResponse.json({ ...publicView(rec), remainingSeconds, polling: pollerStatus(id) });
  } catch (e) {
    return errorResponse(e);
  }
});

export const DELETE = withUser(async (user, _request, { params }: Context) => {
  const { id: raw } = await params;
  const id = raw === "latest" || isTripId(raw) ? await ownTripId(user.id, raw) : null;
  const rec = id ? await readRecord(id) : null;
  if (!rec?.mode) return NextResponse.json({ error: "Unknown trip" }, { status: 404 });
  await endRouteTrip(rec.tripId);
  return new NextResponse(null, { status: 204 });
});
