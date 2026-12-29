// Run with: npm run test:google   (uses Node 24's built-in TypeScript stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  durationToSeconds,
  snapshotFromTrip,
  isNewEstimate,
  remainingNow,
  isTripId,
  buildLaunchUrl,
} from "../src/app/google/util/eta.ts";

const now = new Date("2026-11-23T18:00:00Z");

test("durationToSeconds handles number, string, Long-like and nanos", () => {
  assert.equal(durationToSeconds({ seconds: 90 }), 90);
  assert.equal(durationToSeconds({ seconds: "120", nanos: 500_000_000 }), 120.5);
  assert.equal(durationToSeconds({ seconds: { toNumber: () => 30 } }), 30);
  assert.equal(durationToSeconds(null), null);
});

test("snapshotFromTrip returns null before Google reports a duration", () => {
  assert.equal(snapshotFromTrip({ state: "NEW", execution: {} }, now), null);
});

test("snapshotFromTrip computes etaAt from remaining time", () => {
  const s = snapshotFromTrip(
    {
      state: "ENROUTE",
      updateTime: { seconds: now.getTime() / 1000 - 5 },
      execution: { remainingDuration: { seconds: "600" }, remainingDistanceMeters: 8000 },
    },
    now,
  );
  assert.equal(s.remainingSeconds, 600);
  assert.equal(s.remainingDistanceMeters, 8000);
  assert.equal(s.etaAt, "2026-11-23T18:10:00.000Z");
  assert.equal(s.state, "ENROUTE");
});

test("isNewEstimate dedupes repeated polls of the same Google update", () => {
  const a = { observedAt: now.toISOString(), googleUpdatedAt: "T1", remainingSeconds: 600, remainingDistanceMeters: 1, etaAt: "", state: "ENROUTE" };
  assert.equal(isNewEstimate(undefined, a), true);
  assert.equal(isNewEstimate(a, { ...a, observedAt: "later" }), false);
  assert.equal(isNewEstimate(a, { ...a, googleUpdatedAt: "T2" }), true);
  const noTs = { ...a, googleUpdatedAt: null };
  assert.equal(isNewEstimate(noTs, { ...noTs }), false);
  assert.equal(isNewEstimate(noTs, { ...noTs, remainingSeconds: 540 }), true);
});

test("remainingNow subtracts time since observation and floors at 0", () => {
  const s = { observedAt: "2026-11-23T17:59:00.000Z", remainingSeconds: 600 };
  assert.equal(remainingNow(s, now), 540);
  assert.equal(remainingNow({ ...s, remainingSeconds: 30 }, now), 0);
});

test("isTripId only accepts UUIDv4", () => {
  assert.equal(isTripId("3f1c2a4e-9b7d-4c1a-8e2f-0a1b2c3d4e5f"), true);
  assert.equal(isTripId("../../etc/passwd"), false);
  assert.equal(isTripId("latest"), false);
});

test("buildLaunchUrl matches Google's documented format", () => {
  assert.equal(
    buildLaunchUrl({ destination: "51.0447,-114.0719" }, "TOK"),
    "https://www.google.com/maps/dir/?api=1&destination=51.0447%2C-114.0719&dir_action=navigate&travelmode=driving&action_token=TOK",
  );
  assert.equal(
    buildLaunchUrl({ placeId: "ChIJabc" }, "TOK"),
    "https://www.google.com/maps/dir/?api=1&destination_place_id=ChIJabc&dir_action=navigate&travelmode=driving&action_token=TOK",
  );
});
