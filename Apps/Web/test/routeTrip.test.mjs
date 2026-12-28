// Walking, cycling and transit trips, followed by location. The "city" is one
// straight road: stop A at 500 m, stop B at 6,500 m, the destination at 6,900 m
// and a bus from A to B every 15 minutes. `truth` is when they really arrive.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./helpers/setup.mjs";

const { arrivalTime, buildDirectionsUrl, metresBetween, readPlan, toWaypoint } = await import("../src/app/google/util/routePlan.ts");
const { checkIn, leftMs, newLive, settle } = await import("../src/app/google/util/liveTrip.ts");

const MIN = 60_000;
const T0 = Date.parse("2026-12-28T18:00:00Z");
const WALK = 1.3, BUS = 7.5; // metres a second
const A = 500, B = 6_500, END = 6_900;
// 1 m along the road = 1/70000 of a degree or so at this latitude.
const lngPerM = 1 / metresBetween({ lat: 51, lng: 0 }, { lat: 51, lng: 1 });
const at = (m) => ({ lat: 51, lng: -114 + m * lngPerM });
const where = (p) => (p.lng + 114) / lngPerM;
const rideMs = ((B - A) / BUS) * 1000;
const nextBus = (t) => T0 + 10 * MIN + Math.max(0, Math.ceil((t - T0 - 10 * MIN) / (15 * MIN))) * 15 * MIN;
const walkMs = (m) => (Math.abs(m) / WALK) * 1000;

/** What Google would answer from here, at this time. */
function google(calls) {
  return async (from, mode, when) => {
    calls.push(mode);
    const here = where(from);
    const direct = { movingMs: walkMs(END - here) / (mode === "bicycle" ? 3 : 1), metres: Math.abs(END - here), end: at(END), rides: [], lastWalkMs: 0 };
    if (mode !== "transit") return direct;
    const departs = nextBus(when + walkMs(A - here));
    const ride = { from: at(A), to: at(B), departs, arrives: departs + rideMs };
    const viaBus = { movingMs: walkMs(A - here) + rideMs + walkMs(END - B), metres: END - here, end: at(END), rides: [ride], lastWalkMs: walkMs(END - B) };
    return arrivalTime(viaBus, when) < when + direct.movingMs ? viaBus : direct;
  };
}

/** Runs a journey, checking in every 20 s. `path(t)` is where they really are. */
async function follow(mode, path, truth, { skip = () => false, speed = () => null } = {}) {
  const calls = [], errors = [];
  const live = newLive(mode);
  for (let t = T0; t <= truth + 20 * MIN; t += 20_000) {
    if (!skip(t)) await checkIn(live, { ...at(path(t)), accuracy: 15, speed: speed(t) }, t, google(calls));
    settle(live, t);
    if (live.arrivedAt) return { live, calls, errors, arrivedAt: live.arrivedAt };
    if (t < truth) errors.push({ min: (t - T0) / MIN, off: (t + leftMs(live, t) - truth) / 1000 });
  }
  return { live, calls, errors, arrivedAt: null };
}
const worst = (errors, from = 0, to = Infinity) =>
  Math.max(...errors.filter((e) => e.min >= from && e.min <= to).map((e) => Math.abs(e.off)));

function busJourney({ leaves, late = 0 }) {
  const off = leaves + late + rideMs;
  const truth = off + walkMs(END - B);
  const path = (t) => {
    if (t < leaves + late) return Math.min(A, ((t - T0) / 1000) * WALK);
    if (t < off) return A + ((t - leaves - late) / rideMs) * (B - A);
    return Math.min(END, B + ((t - off) / 1000) * WALK);
  };
  const speed = (t) => (t >= leaves + late && t < off ? BUS : WALK);
  return { path, truth, speed };
}

test("a walk is followed to the door", async () => {
  const truth = T0 + walkMs(END);
  const { errors, arrivedAt, calls } = await follow("walk", (t) => ((t - T0) / 1000) * WALK, truth);
  assert.ok(worst(errors) < 5, `off by ${worst(errors)} s`);
  assert.ok(Math.abs(arrivedAt - truth) < 90_000);
  assert.ok(calls.length < 110, `${calls.length} calls to Google for a 88-minute walk`);
});

test("a slow walker's estimate keeps correcting itself", async () => {
  const slow = WALK * 0.8, truth = T0 + (END / slow) * 1000;
  const { errors } = await follow("walk", (t) => ((t - T0) / 1000) * slow, truth);
  assert.ok(worst(errors, 100) < 180);
});

test("stopping for a coffee doesn't run the time down, or keep asking Google", async () => {
  const stop = T0 + 10 * MIN, go = T0 + 30 * MIN, truth = go + walkMs(END) - 10 * MIN;
  const path = (t) => (Math.min(t, stop) - T0 + Math.max(0, t - go)) / 1000 * WALK;
  const { errors, calls } = await follow("walk", path, truth);
  assert.ok(worst(errors, 30.5) < 25);
  const left = errors.filter((e) => e.min > 12 && e.min < 30).map((e) => e.off / 60 + e.min);
  assert.ok(Math.max(...left) - Math.min(...left) > 15, "arrival should move back while stopped");
  assert.ok(calls.length < 110);
});

test("cycling uses cycling times", async () => {
  const truth = T0 + walkMs(END) / 3;
  const { errors, arrivedAt } = await follow("bicycle", (t) => ((t - T0) / 1000) * WALK * 3, truth);
  assert.ok(worst(errors) < 5);
  assert.ok(Math.abs(arrivedAt - truth) < 60_000);
});

test("a bus on time: the wait, the ride and the walk are all counted", async () => {
  const j = busJourney({ leaves: T0 + 10 * MIN });
  const { errors, arrivedAt } = await follow("transit", j.path, j.truth, j);
  assert.ok(worst(errors) < 60, `off by ${worst(errors)} s`);
  assert.ok(Math.abs(arrivedAt - j.truth) < 90_000);
});

test("a late bus never looks like arriving early for long", async () => {
  const j = busJourney({ leaves: T0 + 10 * MIN, late: 3 * MIN });
  const { errors, arrivedAt } = await follow("transit", j.path, j.truth, j);
  assert.ok(worst(errors) < 200, `off by ${worst(errors)} s`); // no worse than the delay
  assert.ok(worst(errors, 24) < 60, "caught up near the end");
  assert.ok(Math.abs(arrivedAt - j.truth) < 90_000);
});

test("missing the bus moves on to the next one", async () => {
  const j = busJourney({ leaves: T0 + 25 * MIN });
  const { errors } = await follow("transit", j.path, j.truth, j);
  assert.ok(worst(errors, 15) < 60, `off by ${worst(errors, 15)} s after missing it`);
});

test("no signal underground: the countdown carries on", async () => {
  const j = busJourney({ leaves: T0 + 10 * MIN });
  const skip = (t) => t > T0 + 11 * MIN && t < T0 + 10 * MIN + rideMs;
  const { errors, arrivedAt } = await follow("transit", j.path, j.truth, { ...j, skip });
  assert.ok(worst(errors) < 60);
  assert.ok(Math.abs(arrivedAt - j.truth) < 90_000);
});

test("riding past the destination isn't arriving", async () => {
  const live = newLive("transit");
  await checkIn(live, { ...at(0), accuracy: 10, speed: 1 }, T0, google([]));
  await checkIn(live, { ...at(END), accuracy: 10, speed: 9 }, T0 + 20_000, google([]));
  assert.equal(live.arrivedAt, null);
});

test("a campus with two gates: arriving at either counts, passing one doesn't", async () => {
  // Google picks whichever gate suits where you are: 3,000 m until you're past it.
  const ask = async (from) => {
    const here = where(from), gate = here < 500 || (here > 2_500 && here < 3_050) ? 3_000 : END;
    return { movingMs: walkMs(gate - here), metres: Math.abs(gate - here), end: at(gate), rides: [], lastWalkMs: 0 };
  };
  const live = newLive("bicycle");
  const go = (m, min) => checkIn(live, { ...at(m), accuracy: 10, speed: 4 }, T0 + min * MIN, ask);
  await go(0, 0);
  await go(2_000, 1); // now thinks they're heading for the far gate
  await go(2_990, 1.5);
  assert.equal(live.arrivedAt, null, "passing the near gate");
  await go(3_000, 2); // still there when Google is next asked
  assert.equal(live.arrivedAt, T0 + 2 * MIN);
});

test("losing GPS at the door counts as arriving, but not far from it", async () => {
  for (const [last, arrives] of [[END - 100, true], [END - 900, false]]) {
    const live = newLive("walk");
    await checkIn(live, { ...at(last), accuracy: 15, speed: 1 }, T0, google([]));
    settle(live, T0 + 5 * MIN);
    assert.equal(live.arrivedAt !== null, arrives, `${END - last} m away`);
  }
});

test("a trip with no news long after it should have ended is given up", async () => {
  const live = newLive("walk");
  await checkIn(live, { ...at(END - 900), accuracy: 15, speed: 1 }, T0, google([]));
  settle(live, T0 + 30 * MIN);
  assert.equal(live.lost, false);
  settle(live, T0 + 60 * MIN);
  assert.equal(live.lost, true);
});

test("Google failing keeps the last estimate and tries again", async () => {
  const live = newLive("walk");
  await checkIn(live, { ...at(0), accuracy: 15, speed: 1 }, T0, google([]));
  await checkIn(live, { ...at(80), accuracy: 15, speed: 1 }, T0 + MIN, async () => { throw new Error("down"); });
  assert.ok(Math.abs(leftMs(live, T0 + MIN) - (walkMs(END) - MIN)) < 1000);
  await checkIn(live, { ...at(500), accuracy: 15, speed: 1 }, T0 + 2 * MIN, google([]));
  assert.ok(Math.abs(leftMs(live, T0 + 2 * MIN) - walkMs(END - 500)) < 1000);
});

test("reads Google's reply, leaving the unplanned wait to the timetable", () => {
  const stop = (lat) => ({ location: { latLng: { latitude: lat, longitude: -114 } } });
  const plan = readPlan({ routes: [{ duration: "1758s", distanceMeters: 8432, legs: [{
    endLocation: { latLng: { latitude: 51.07, longitude: -114.13 } },
    steps: [
      { travelMode: "WALK", staticDuration: "250s" },
      { travelMode: "TRANSIT", staticDuration: "960s", transitDetails: { stopDetails: {
        departureStop: stop(51.04), arrivalStop: stop(51.06), departureTime: "2026-12-28T10:48:00Z", arrivalTime: "2026-12-28T11:04:00Z" } } },
      { travelMode: "WALK", staticDuration: "200s" }, { travelMode: "WALK", staticDuration: "100s" },
    ] }] }] });
  assert.equal(plan.metres, 8432);
  assert.deepEqual(plan.end, { lat: 51.07, lng: -114.13 });
  assert.equal(plan.lastWalkMs, 300_000);
  assert.equal(new Date(arrivalTime(plan, Date.parse("2026-12-28T10:42:00Z"))).toISOString(), "2026-12-28T11:09:00.000Z");
  assert.equal(readPlan({}), null); // no route found
});

test("destinations are sent the way Google wants them", () => {
  assert.deepEqual(toWaypoint({ destination: "51.0459,-114.0277" }), { location: { latLng: { latitude: 51.0459, longitude: -114.0277 } } });
  assert.deepEqual(toWaypoint({ destination: "Calgary Tower" }), { address: "Calgary Tower" });
  assert.deepEqual(toWaypoint({ placeId: "abc" }), { placeId: "abc" });
  const url = new URL(buildDirectionsUrl({ destination: "Calgary Tower" }, "bicycle"));
  assert.equal(url.searchParams.get("travelmode"), "bicycling");
  assert.equal(url.searchParams.get("destination"), "Calgary Tower");
});
