// Run with: npm run test:google
// Which step the app's trip screen shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tripStep } from "../../Android/src/lib/tripStep.ts";

const now = Date.parse("2026-12-28T20:00:00Z");
const trip = (state, mode = "drive", minutesOld = 5) => ({
  state, mode, createdAt: new Date(now - minutesOld * 60_000).toISOString(),
});

test("no trip, or one that's over: ask where they're going", () => {
  assert.equal(tripStep(null, false, now), "where");
  assert.equal(tripStep(trip("ARRIVED"), false, now), "where");
  assert.equal(tripStep(trip("CLIENT_ERROR"), false, now), "where");
  assert.equal(tripStep(trip("ENROUTE", "drive", 13 * 60), false, now), "where");
});

test("a new drive waits for Maps, which is what gives the time to fill", () => {
  assert.equal(tripStep(trip("NEW"), false, now), "maps");
});

test("other trips don't wait for Maps, as they use the phone's location", () => {
  for (const mode of ["walk", "bicycle", "transit"]) assert.equal(tripStep(trip("NEW", mode), false, now), "music");
});

test("on the way without music: choose some", () => {
  assert.equal(tripStep(trip("ENROUTE"), false, now), "music");
  assert.equal(tripStep(trip("SUSPENDED"), false, now), "music");
});

test("once the music is running, only the trip shows, until it has finished", () => {
  for (const state of ["NEW", "ENROUTE", "SUSPENDED", "ARRIVED"]) {
    assert.equal(tripStep(trip(state), true, now), "going");
  }
});
