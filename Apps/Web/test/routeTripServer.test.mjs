// Walking, cycling and transit trips on the server: who they belong to, what
// is kept, and that the DJ can follow them. Google's Routes API is a stand-in.
import { dataDir } from "./helpers/setup.mjs";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const accounts = await import("../src/app/account/util/accounts.ts");
const store = await import("../src/app/google/util/tripStore.ts");
const rt = await import("../src/app/google/util/routeTrips.ts");
const { refreshTrip } = await import("../src/app/google/util/trips.ts");
const { startPolling, pollerStatus } = await import("../src/app/google/util/poller.ts");
const { saveTokens } = await import("../src/app/spotify/util/tokenStore.ts");
const dj = await import("../src/app/drive/util/dj.ts");

const HERE = { lat: 51.0443, lng: -114.0631, accuracy: 10, speed: 1 };
const DOOR = { lat: 51.0543, lng: -114.0631 };
const reply = (seconds) => ({ routes: [{ duration: `${seconds}s`, distanceMeters: 1112, legs: [{ endLocation: { latLng: { latitude: DOOR.lat, longitude: DOOR.lng } } }] }] });

const realFetch = globalThis.fetch;
let asked, answer, queued, user, n = 0;
beforeEach(() => {
  asked = []; queued = []; answer = () => Response.json(reply(777));
  user = accounts.addUser(`Walker ${++n}`).id;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("routes.googleapis.com")) {
      asked.push(JSON.parse(init.body));
      return answer();
    }
    if (init.method === "POST") { queued.push(url); return new Response(null, { status: 204 }); }
    return Response.json({ is_playing: true, progress_ms: 170_000, item: { uri: "own", name: "own", duration_ms: 200_000 } });
  };
});
afterEach(() => dj.stopDj(user));
after(() => { globalThis.fetch = realFetch; });

test("a walk starts with an estimate and a Maps link in walking mode", async () => {
  const { tripId, launchUrl } = await rt.startRouteTrip(user, "walk", { destination: "Calgary Zoo" }, HERE);
  assert.match(launchUrl, /travelmode=walking/);
  assert.equal(asked[0].travelMode, "WALK");
  assert.deepEqual(asked[0].destination, { address: "Calgary Zoo" });
  assert.equal(asked[0].departureTime, undefined);
  const rec = await refreshTrip(tripId);
  assert.equal(rec.lastState, "ENROUTE");
  assert.equal(rt.latestReading(rec).remainingSeconds, 777);
  assert.equal(await store.ownTripId(user, "latest"), tripId);
});

test("Maps is sent to the exact place Google chose for the name", async () => {
  answer = () => Response.json({ ...reply(777), geocodingResults: { destination: { placeId: "ChIJchosen" } } });
  const { launchUrl } = await rt.startRouteTrip(user, "transit", { destination: "University" }, HERE);
  const link = new URL(launchUrl).searchParams;
  assert.equal(link.get("destination"), "University");
  assert.equal(link.get("destination_place_id"), "ChIJchosen");
});

test("no way there is reported, and no trip is left behind", async () => {
  answer = () => Response.json({});
  await assert.rejects(rt.startRouteTrip(user, "walk", { destination: "London" }, HERE), rt.NoRouteError);
  assert.equal(await store.ownTripId(user, "latest"), null);
});

test("reaching the door ends the trip", async () => {
  const { tripId } = await rt.startRouteTrip(user, "bicycle", { destination: "x" }, HERE);
  const rec = await rt.trackTrip(await store.readRecord(tripId), { ...DOOR, accuracy: 10, speed: 0 });
  assert.equal(rec.lastState, "ARRIVED");
  assert.equal((await store.readRecord(tripId)).lastState, "ARRIVED");
  const drive = await dj.currentDrive(user, false);
  assert.equal(drive.arrived, true);
  assert.ok(Math.abs(drive.arrivedAt - Date.now()) < 2000);
});

test("ending a trip stops the DJ following it", async () => {
  const { tripId } = await rt.startRouteTrip(user, "walk", { destination: "x" }, HERE);
  assert.equal((await dj.currentDrive(user, false)).remainingMs > 700_000, true);
  await rt.endRouteTrip(tripId);
  assert.equal(await dj.currentDrive(user, false), null);
  const rec = await rt.trackTrip(await store.readRecord(tripId), HERE);
  assert.equal(rec.lastState, "ENDED"); // a late check-in doesn't revive it
});

test("these trips are never polled at Google Navigation Connect", async () => {
  const { tripId } = await rt.startRouteTrip(user, "walk", { destination: "x" }, HERE);
  await startPolling(tripId);
  assert.equal(pollerStatus(tripId), null);
});

test("after a server restart, the next check-in picks the trip up again", async () => {
  const { tripId } = await rt.startRouteTrip(user, "walk", { destination: "x" }, HERE);
  globalThis.__spotidriveLiveTrips.clear();
  assert.equal(rt.latestReading(await refreshTrip(tripId)), null);
  const rec = await rt.trackTrip(await store.readRecord(tripId), HERE);
  assert.equal(rt.latestReading(rec).remainingSeconds, 777);
});

test("neither the position nor Google's times are written to disk", async () => {
  await saveTokens(user, { access: "a", refresh: "r", expiresAt: Date.now() + 3_600_000 });
  const { tripId } = await rt.startRouteTrip(user, "walk", { destination: "x" }, { ...HERE, lat: 51.044321 });
  await rt.trackTrip(await store.readRecord(tripId), { ...HERE, lat: 51.044321 });
  const pool = Array.from({ length: 12 }, (_, k) => ({ uri: `s${k}`, name: `${k}`, duration_ms: 200_000 }));
  dj.startDj(user, "list", pool, { first: [], last: [] }, "arrive", tripId);
  for (let i = 0; i < 100 && queued.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(queued.length, 1, "the DJ queues a song for a walk");
  await new Promise((r) => setTimeout(r, 50));

  // Everything but the id, the start time and the link, which hold none of it.
  const { createdAt, launchUrl, ...kept } = await store.readRecord(tripId);
  assert.ok(createdAt);
  assert.doesNotMatch(launchUrl, /51\.04/);
  assert.deepEqual(kept, {
    tripId, name: "", mode: "walk", destination: { destination: "x" },
    tokenExpiresAt: null, baseline: null, events: [], lastState: "ENROUTE",
  });
  const dir = path.join(dataDir, "drives", user);
  const log = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), "utf8")).join("");
  const line = log.split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((e) => e.kind === "queued");
  assert.equal(line.driveLeftMs, null);
  assert.doesNotMatch(log, /51\.04/);
});

test("positions are forgotten on arrival", async () => {
  const { tripId } = await rt.startRouteTrip(user, "walk", { destination: "x" }, HERE);
  await rt.trackTrip(await store.readRecord(tripId), { ...DOOR, accuracy: 10, speed: 0 });
  const { seen, asked: last, start } = globalThis.__spotidriveLiveTrips.get(tripId);
  assert.deepEqual([seen, last, start], [null, null, null]);
  assert.equal(rt.latestReading(await store.readRecord(tripId)).remainingSeconds, 0);
});

test("transit asks for a departure time", async () => {
  await rt.startRouteTrip(user, "transit", { placeId: "abc" }, HERE);
  assert.equal(asked[0].travelMode, "TRANSIT");
  assert.ok(Math.abs(Date.parse(asked[0].departureTime) - Date.now()) < 5000);
});
