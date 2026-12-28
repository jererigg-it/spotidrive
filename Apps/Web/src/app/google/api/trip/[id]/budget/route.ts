// GET /google/api/trip/{id}/budget   (id may be "latest")
// The time budget for the Spotify side: remaining seconds right now.
//
// 200 { tripId, state, remainingSeconds, reportedRemainingSeconds, observedAt, etaAt, baselineSeconds }
// 202 trip exists but Google has not reported an ETA yet (driver hasn't started / consented)
import { NextResponse } from "next/server";
import { withUser } from "@/app/account/util/withUser";
import { isTripId, remainingNow } from "@/app/google/util/eta";
import { errorResponse } from "@/app/google/util/navconnect";
import { latestReading } from "@/app/google/util/routeTrips";
import { ownTripId } from "@/app/google/util/tripStore";
import { refreshTrip } from "@/app/google/util/trips";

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
});
