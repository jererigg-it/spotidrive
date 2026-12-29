// Run with: npm run test:google
// The words at the top of the app's trip screens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's files leave ".ts" off their imports, which Node doesn't accept.
registerHooks({
  resolve: (name, context, next) => next(context.parentURL?.includes("/Android/src/") && /^\.\/\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { tripHeading, whereAndWhen, timeLeftMs } = await import("../../Android/src/lib/tripWords.ts");

const now = Date.parse("2026-12-29T20:00:00Z");
const at = (time) => new Date(time).toISOString().slice(11, 16);
const trip = (state, remainingSeconds = null, more = {}) => ({
  state, mode: "drive", remainingSeconds, latest: null,
  createdAt: new Date(now - 300_000).toISOString(), destination: { destination: "Calgary Tower" }, ...more,
});

test("on the way: the time left, then where and when", () => {
  const t = trip("ENROUTE", 18 * 60);
  assert.equal(tripHeading(t, now), "18 min");
  assert.deepEqual(whereAndWhen(t, now, at), ["Calgary Tower", " at 20:18"]);
  assert.equal(tripHeading(trip("ENROUTE", 72 * 60), now), "1 h 12 min");
  assert.equal(tripHeading(trip("ENROUTE", 120 * 60), now), "2 h");
  assert.equal(tripHeading(trip("ENROUTE", 20), now), "under a minute");
});

test("no time yet: says what it's waiting for", () => {
  assert.equal(tripHeading(trip("NEW"), now), "Waiting for Maps");
  assert.equal(tripHeading(trip("NEW", null, { mode: "walk" }), now), "Finding you");
  assert.equal(tripHeading(trip("ENROUTE"), now), "On the way");
  assert.deepEqual(whereAndWhen(trip("ENROUTE"), now, at), ["Calgary Tower", ""]);
  assert.equal(tripHeading(null, now), "Music's on");
  assert.equal(whereAndWhen(null, now, at), null);
});

test("arrived: the time is when it happened, and nothing counts down", () => {
  const t = trip("ARRIVED", 0, { latest: { observedAt: "2026-12-29T19:42:00Z" } });
  assert.equal(tripHeading(t, now), "You're here");
  assert.deepEqual(whereAndWhen(t, now, at), ["Calgary Tower", ", 19:42"]);
  assert.equal(timeLeftMs(t, now), null);
});

test("a place known only by Google's id isn't shown", () => {
  assert.deepEqual(whereAndWhen(trip("ENROUTE", 600, { destination: { placeId: "ChIJabc" } }), now, at), ["Arriving about 20:10", ""]);
});

test("a trip from yesterday isn't counted down", () => {
  const old = trip("ENROUTE", 600, { createdAt: new Date(now - 24 * 3600_000).toISOString() });
  assert.equal(tripHeading(old, now), "Trip over");
  assert.equal(timeLeftMs(old, now), null);
});
