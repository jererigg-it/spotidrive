// Two users on one server: nothing one of them does may reach the other.
// Spotify is a stand-in for `fetch`; the database and the DJ are the real ones.
import { dataDir } from "./helpers/setup.mjs";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const accounts = await import("../src/app/account/util/accounts.ts");
const tokens = await import("../src/app/spotify/util/tokenStore.ts");
const { RefreshToken } = await import("../src/app/spotify/util/refresher.ts");
const logins = await import("../src/app/spotify/util/loginState.ts");
const trips = await import("../src/app/google/util/tripStore.ts");
const endings = await import("../src/app/drive/util/endingChoice.ts");
const dj = await import("../src/app/drive/util/dj.ts");

const HOUR = 60 * 60 * 1000;
const login = (who, expiresAt = Date.now() + HOUR) => ({ access: `${who}-access`, refresh: `${who}-refresh`, expiresAt });
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const trip = (n, minutesAgo = 0, more = {}) => ({
  tripId: uuid(n), name: `projects/1/trips/${uuid(n)}`,
  createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  destination: { destination: `place ${n}` }, launchUrl: "https://example.test/", tokenExpiresAt: null,
  baseline: null, events: [], lastState: "NEW", ...more,
});

let ann, ben, n = 0;
afterEach(() => { for (const id of [ann, ben]) dj.stopDj(id); });
beforeEach(() => {
  n++;
  ann = accounts.addUser(`Ann ${n}`).id;
  ben = accounts.addUser(`Ben ${n}`).id;
});

const realFetch = globalThis.fetch;
after(() => { globalThis.fetch = realFetch; });

// ---- Spotify logins --------------------------------------------------------

test("each user has their own Spotify login, and disconnecting one leaves the other", async () => {
  await tokens.saveTokens(ann, login("ann"));
  await tokens.saveTokens(ben, login("ben"));
  assert.equal(await RefreshToken(ann), "ann-access");
  assert.equal(await RefreshToken(ben), "ben-access");
  await tokens.clearTokens(ann);
  assert.equal(await RefreshToken(ann), undefined);
  assert.equal(await RefreshToken(ben), "ben-access");
});

test("Spotify logins are encrypted in the database files", async () => {
  await tokens.saveTokens(ann, login("findme"));
  for (const f of readdirSync(dataDir).filter((f) => f.includes(".db"))) {
    assert.ok(!readFileSync(path.join(dataDir, f), "latin1").includes("findme"), f);
  }
});

test("a login copied onto another user's row can't be opened", async () => {
  await tokens.saveTokens(ann, login("ann"));
  await tokens.saveTokens(ben, login("ben"));
  const { db } = await import("../src/app/account/util/db.ts");
  db().prepare("UPDATE spotify_logins SET tokens = (SELECT tokens FROM spotify_logins WHERE user_id = ?) WHERE user_id = ?").run(ann, ben);
  assert.equal(await tokens.readTokens(ben), null);
});

test("two requests at once refresh an expired login only once", async () => {
  await tokens.saveTokens(ann, login("ann", 0));
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 20));
    return Response.json({ access_token: "ann-new", refresh_token: "ann-refresh-2", expires_in: 3600 });
  };
  assert.deepEqual(await Promise.all([RefreshToken(ann), RefreshToken(ann)]), ["ann-new", "ann-new"]);
  assert.equal(calls, 1);
  assert.equal((await tokens.readTokens(ann)).refresh, "ann-refresh-2");
});

test("disconnecting during a refresh doesn't bring the login back", async () => {
  await tokens.saveTokens(ann, login("ann", 0));
  globalThis.fetch = async () => {
    await tokens.clearTokens(ann);
    return Response.json({ access_token: "late", expires_in: 3600 });
  };
  assert.equal(await RefreshToken(ann), undefined);
  assert.equal(await tokens.readTokens(ann), null);
});

test("a Spotify login can only be finished by the user who started it, once, within ten minutes", () => {
  const now = Date.now();
  const state = logins.startLogin(ann, now);
  assert.equal(logins.finishLogin(ben, state, now), false);
  assert.equal(logins.finishLogin(ann, state, now), true);
  assert.equal(logins.finishLogin(ann, state, now), false);
  assert.equal(logins.finishLogin(ann, logins.startLogin(ann, now), now + 10 * 60_000 + 1), false);
});

// ---- Trips and endings -----------------------------------------------------

test("'latest' means the user's own newest trip", async () => {
  await trips.createRecord(ann, trip(n * 10 + 1, 30));
  await trips.createRecord(ann, trip(n * 10 + 2, 20));
  await trips.createRecord(ben, trip(n * 10 + 3, 1));
  assert.equal(await trips.ownTripId(ann, "latest"), uuid(n * 10 + 2));
  assert.equal(await trips.ownTripId(ben, "latest"), uuid(n * 10 + 3));
});

test("a user can't open someone else's trip, even with its id", async () => {
  await trips.createRecord(ann, trip(n * 10));
  assert.equal(await trips.ownTripId(ann, uuid(n * 10)), uuid(n * 10));
  assert.equal(await trips.ownTripId(ben, uuid(n * 10)), null);
  assert.equal(await trips.ownTripId(ben, "latest"), null);
});

test("readings arriving together are all kept", async () => {
  const id = uuid(n * 10);
  await trips.createRecord(ann, trip(n * 10));
  const at = Date.now();
  const snap = (i) => ({
    observedAt: new Date(at + i * 60_000).toISOString(), googleUpdatedAt: new Date(at + i * 60_000).toISOString(),
    remainingSeconds: 900 - i * 60, etaAt: new Date(at + 900_000).toISOString(), state: "ENROUTE",
  });
  await Promise.all([1, 2, 3].map((i) => trips.appendSnapshot(id, "ENROUTE", snap(i))));
  const rec = await trips.readRecord(id);
  assert.equal(rec.events.length, 3);
  assert.equal(rec.baseline.remainingSeconds, 840);
  assert.equal(rec.lastState, "ENROUTE");
});

test("each user has their own ending", async () => {
  const before = await endings.readEnding(ben);
  const other = ["arrive", "continue"].find((e) => e !== before);
  await endings.saveEnding(ann, other);
  assert.equal(await endings.readEnding(ann), other);
  assert.equal(await endings.readEnding(ben), before);
});

test("an ending that no longer exists becomes the usual one", async () => {
  for (const gone of ["pause", "arrive-quick"]) {
    assert.equal(endings.isEnding(gone), false);
    await endings.saveEnding(ann, gone); // as saved by an older version
    assert.equal(await endings.readEnding(ann), "arrive");
  }
});

// ---- The DJ ----------------------------------------------------------------

test("two DJs run at once, each with its own songs, Spotify and drive", async () => {
  const queued = [];
  globalThis.fetch = async (url, init) => {
    const who = init.headers.Authorization.replace("Bearer ", "").replace("-access", "");
    if (init.method === "POST") {
      queued.push([who, new URL(url).searchParams.get("uri")]);
      return new Response(null, { status: 204 });
    }
    return Response.json({
      is_playing: true, progress_ms: 170_000,
      item: { uri: `${who}-own`, name: "own", duration_ms: 200_000 },
    });
  };
  const observedAt = new Date().toISOString();
  const reading = { observedAt, googleUpdatedAt: observedAt, remainingSeconds: 1800, etaAt: observedAt, state: "ENROUTE" };
  for (const [i, [who, id]] of [["ann", ann], ["ben", ben]].entries()) {
    await tokens.saveTokens(id, login(who));
    await trips.createRecord(id, trip(n * 10 + i, 0, { lastState: "ENROUTE", events: [reading], baseline: reading }));
    const pool = Array.from({ length: 12 }, (_, k) => ({ uri: `${who}-song-${k}`, name: `${k}`, duration_ms: 200_000 }));
    dj.startDj(id, `${who}'s list`, pool, { first: [], last: [] }, "continue", uuid(n * 10 + i));
  }
  for (let i = 0; i < 100 && queued.length < 2; i++) await new Promise((r) => setTimeout(r, 10));

  assert.deepEqual(queued.map(([who]) => who).sort(), ["ann", "ben"]);
  for (const [who, uri] of queued) assert.ok(uri.startsWith(`${who}-song-`), `${who} got ${uri}`);
  assert.equal(dj.djStatus(ann).playlist, "ann's list");

  dj.stopDj(ann);
  assert.equal(dj.djStatus(ann).active, false);
  assert.equal(dj.djStatus(ben).active, true);
});

test("a song someone adds reaches their own DJ, and survives a change of playlist", () => {
  const start = (id) => dj.startDj(id, "list", [], { first: [], last: [] }, "arrive");
  const mine = { uri: "spotify:track:mine", name: "Mine", duration_ms: 200_000 };
  start(ann);
  start(ben);
  dj.songAdded(ann, mine);
  assert.equal(dj.djStatus(ann).next, "Mine");
  assert.equal(dj.djStatus(ben).next, null);
  start(ann); // it's still in Spotify's queue
  assert.equal(dj.djStatus(ann).next, "Mine");
  dj.stopDj(ann);
  dj.stopDj(ben);
  dj.songAdded(ann, mine); // no DJ running: nothing to plan around
  assert.equal(dj.djStatus(ann).next, null);
});

test("removing a user deletes their logins, trips and drive logs, and nobody else's", async () => {
  for (const [i, id] of [ann, ben].entries()) {
    await tokens.saveTokens(id, login("x"));
    await trips.createRecord(id, trip(n * 10 + i));
    dj.startDj(id, "list", [], { first: [], last: [] }, "continue");
    dj.stopDj(id);
  }
  const logs = (id) => path.join(dataDir, "drives", id);
  for (let i = 0; i < 100 && !(existsSync(logs(ann)) && existsSync(logs(ben))); i++) await new Promise((r) => setTimeout(r, 10));
  await new Promise((r) => setTimeout(r, 50)); // let the last log lines land

  accounts.removeUser(ann);
  assert.equal(await tokens.readTokens(ann), null);
  assert.equal(await trips.readRecord(uuid(n * 10)), null);
  assert.equal(existsSync(logs(ann)), false);
  assert.ok(await tokens.readTokens(ben));
  assert.ok(await trips.readRecord(uuid(n * 10 + 1)));
  assert.equal(existsSync(logs(ben)), true);
});

// ---- Stopping -----------------------------------------------------------------

test("Stop music pauses that user's Spotify and nobody else's", async () => {
  await tokens.saveTokens(ann, login("ann"));
  await tokens.saveTokens(ben, login("ben"));
  const calls = [];
  let reply = () => new Response(null, { status: 204 });
  globalThis.fetch = async (url, init) => {
    calls.push([init.headers.Authorization, init.method, new URL(url).pathname]);
    return reply();
  };
  for (const id of [ann, ben]) dj.startDj(id, "list", [], { first: [], last: [] }, "arrive");
  assert.equal(await dj.stopMusic(ann), true);
  assert.deepEqual(calls.filter(([, method]) => method === "PUT"), [["Bearer ann-access", "PUT", "/v1/me/player/pause"]]);
  assert.equal(dj.djStatus(ann).active, false);
  assert.equal(dj.djStatus(ben).active, true);

  // Spotify refuses if it's already paused, or closed. It's quiet either way.
  for (const status of [403, 404]) {
    reply = () => Response.json({ error: { message: "no" } }, { status });
    assert.equal(await dj.stopMusic(ann), true, String(status));
  }
  reply = () => Response.json({ error: { message: "broken" } }, { status: 502 });
  assert.equal(await dj.stopMusic(ann), false);
});

test("changing the ending for this trip only leaves the remembered one alone", async () => {
  await endings.saveEnding(ann, "arrive");
  dj.startDj(ann, "list", [], { first: [], last: [] }, "arrive");
  dj.setDjEnding(ann, "continue");
  assert.equal(dj.djStatus(ann).ending, "continue");
  assert.equal(await endings.readEnding(ann), "arrive");
});
