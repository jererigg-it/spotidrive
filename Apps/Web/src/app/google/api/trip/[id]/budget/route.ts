// GET /google/api/trip/{id}/budget   (id may be "latest")
// The time budget for the Spotify side: remaining seconds right now.
//
// 200 { tripId, state, remainingSeconds, reportedRemainingSeconds, observedAt, etaAt, baselineSeconds }
// 202 trip exists but Google has not reported an ETA yet (driver hasn't started / consented)
import { NextResponse } from "next/server";
import { isTripId, remainingNow } from "@/app/google/util/eta";
import { errorResponse } from "@/app/google/util/navconnect";
import { latestTripId } from "@/app/google/util/tripStore";
import { refreshTrip } from "@/app/google/util/trips";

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
    if (!latest) {
      return NextResponse.json(
        { tripId: id, state: rec.lastState, error: "No ETA reported yet" },
        { status: 202 },
      );
    }
    return NextResponse.json({
      tripId: id,
      state: rec.lastState,
      remainingSeconds: rec.lastState === "ARRIVED" ? 0 : remainingNow(latest, new Date()),
      reportedRemainingSeconds: latest.remainingSeconds,
      observedAt: latest.observedAt,
      etaAt: latest.etaAt,
      baselineSeconds: rec.baseline?.remainingSeconds ?? null,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
