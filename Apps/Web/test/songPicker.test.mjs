// Run with: npm run test:google
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickNext, endingCost, TARGET_LATE_MS } from "../src/app/drive/util/songPicker.ts";

const sec = (s) => s * 1000;
const song = (uri, seconds) => ({ uri, duration_ms: sec(seconds) });

/** Repeatable "random" numbers, so a failure can be reproduced. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A made-up playlist: songs between 2:20 and 5:00. */
function playlist(size, random) {
  return Array.from({ length: size }, (_, i) => song(`s${i}`, 140 + Math.floor(random() * 160)));
}

const LEAD = 40; // choose the next song this many seconds before the current one ends

/**
 * Plays a whole drive. `readings` is [seconds since start, seconds remaining].
 * Returns how many seconds after arrival the music ended (negative = early).
 */
function drive(readings, arrival, pool, random, plan, log = []) {
  let end = 20 + random() * 200; // when the song already playing finishes
  const played = [];
  for (;;) {
    const now = Math.max(0, end - LEAD);
    const [at, left] = readings.filter(([t]) => t <= now).at(-1);
    const remaining = Math.max(0, left - (now - at));
    const next = pickNext(sec(remaining - (end - now)), pool, played, random, plan);
    if (!next) return end - arrival;
    played.push(next.uri);
    log.push(next.uri);
    end += next.duration_ms / 1000;
  }
}

function manyDrives(readings, arrival, size = 60, runs = 500) {
  const results = [];
  for (let seed = 1; seed <= runs; seed++) {
    const random = seeded(seed);
    results.push(drive(readings, arrival, playlist(size, random), random));
  }
  results.sort((a, b) => a - b);
  const at = (q) => Math.round(results[Math.floor(q * (runs - 1))]);
  return { p10: at(0.1), median: at(0.5), p90: at(0.9), early: results.filter((r) => r < 0).length / runs };
}

/** The same, with the first few songs of the playlist chosen some way. */
function plannedDrives(readings, arrival, choose, size = 60, runs = 300) {
  const late = [], logs = [];
  for (let seed = 1; seed <= runs; seed++) {
    const random = seeded(seed);
    const pool = playlist(size, random);
    const log = [];
    late.push(drive(readings, arrival, pool, random, { first: [], last: [], ...choose(pool) }, log));
    logs.push(log);
  }
  const sorted = [...late].sort((a, b) => a - b);
  const at = (q) => Math.round(sorted[Math.floor(q * (runs - 1))]);
  const share = (test) => logs.filter(test).length / runs;
  return { p10: at(0.1), median: at(0.5), p90: at(0.9), min: at(0), max: at(1), early: late.filter((x) => x < 0).length / runs, share };
}
// The picker may leave up to 5 s (START_BY_MS); the DJ's last check covers those.
const neverEarly = (r) => r.min >= -5;
const brief = (r) => JSON.stringify({ ...r, share: undefined });

test("late is preferred to early by the same amount", () => {
  const gap = sec(200);
  assert.equal(endingCost(gap, gap + TARGET_LATE_MS), 0);
  assert.ok(endingCost(gap, sec(230)) < endingCost(gap, sec(170)));
});

test("picks the song that fits when one is left", () => {
  const pool = [song("short", 150), song("fits", 215), song("long", 290)];
  assert.equal(pickNext(sec(200), pool)?.uri, "fits");
});

test("adds nothing when the drive is all but over", () => {
  assert.equal(pickNext(sec(5), [song("a", 180)]), null);
  assert.equal(pickNext(sec(-60), [song("a", 180)]), null);
});

test("finds a two-song ending", () => {
  // 380 s to fill: b + c (400) is the closest.
  const pool = [song("a", 300), song("b", 190), song("c", 210)];
  assert.ok(["b", "c"].includes(pickNext(sec(380), pool)?.uri));
});

// Jerry, 29 Dec: a song should still be playing on arrival, and songs that were
// chosen may end as late as they like.
const plan = (first, last = []) => ({ first, last });

test("a chosen song plays if it starts before arriving, however late it ends", () => {
  const [a, b, filler] = [song("a", 290), song("b", 300), song("filler", 150)];
  const pool = [filler, a, b];
  for (const gap of [10, 60, 145, 290]) {
    assert.equal(pickNext(sec(gap), pool, [], undefined, plan([a, b]))?.uri, "a", `${gap} s`);
  }
  assert.equal(pickNext(sec(10), pool, ["a"], undefined, plan([a, b]))?.uri, "b");
  assert.equal(pickNext(sec(2), pool, [], undefined, plan([a, b])), null, "no time to start it");
});

test("favourites play in order, and the last one may end late", () => {
  const [a, b] = [song("a", 200), song("b", 290)];
  const pool = [song("filler", 150), a, b];
  assert.equal(pickNext(sec(250), pool, [], undefined, plan([], [a, b]))?.uri, "a");
  assert.equal(pickNext(sec(50), pool, ["a"], undefined, plan([], [a, b]))?.uri, "b");
});

test("a chosen song gives way when the favourite couldn't start in time", () => {
  const [chosen, favourite] = [song("chosen", 200), song("favourite", 240)];
  const pool = [chosen, favourite];
  assert.equal(pickNext(sec(250), pool, [], undefined, plan([chosen], [favourite]))?.uri, "chosen");
  assert.equal(pickNext(sec(150), pool, [], undefined, plan([chosen], [favourite]))?.uri, "favourite");
});

test("while there's driving left there's always a song, even if none fits well", () => {
  const pool = [song("a", 280), song("b", 300)];
  for (let gap = 6; gap <= 600; gap += 7) assert.ok(pickNext(sec(gap), pool), `${gap} s: nothing`);
});

test("doesn't repeat a song until the playlist runs out", () => {
  const pool = [song("a", 200), song("b", 200)];
  assert.equal(pickNext(sec(3600), pool, ["a"])?.uri, "b");
  assert.equal(pickNext(sec(3600), pool, ["b", "a"])?.uri, "b");
});

test("copes with an empty playlist and doesn't reorder the caller's list", () => {
  assert.equal(pickNext(sec(600), []), null);
  const pool = playlist(20, seeded(1));
  const before = pool.map((s) => s.uri);
  pickNext(sec(600), pool);
  assert.deepEqual(pool.map((s) => s.uri), before);
});

test("varies the first song", () => {
  const pool = playlist(40, seeded(1));
  const firsts = new Set();
  for (let i = 1; i <= 50; i++) firsts.add(pickNext(sec(1800), pool, [], seeded(i))?.uri);
  assert.ok(firsts.size > 15, `only ${firsts.size} different first songs`);
});

test("steady 30 min drive: never early, and under a minute late", (t) => {
  const r = manyDrives([[0, 1800]], 1800);
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.early === 0 && r.p90 <= 60, JSON.stringify(r));
});

test("traffic adds 6 min halfway: still never early, and under a minute late", (t) => {
  const r = manyDrives([[0, 1800], [900, 1260]], 2160);
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.early === 0 && r.p90 <= 60, JSON.stringify(r));
});

// Timings only, from the test drive of 19 Dec 2026 (parked for the first ~8 min).
const REAL_DRIVE = [
  [0, 620], [79, 610], [140, 605], [201, 606], [262, 583], [324, 585], [385, 587],
  [415, 614], [476, 612], [537, 607], [598, 550], [659, 488], [720, 409], [780, 337],
  [841, 254], [902, 194], [963, 194], [1024, 52], [1054, 0],
];
test("the real test drive: how close it would have been", (t) => {
  const r = manyDrives(REAL_DRIVE, 1054);
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.median >= 0 && r.median <= 120, JSON.stringify(r));
});

test("a 2000-song playlist is still quick, even when nothing fits", (t) => {
  // Every song is 200 s, so no ending is close enough to stop the search early.
  const pool = Array.from({ length: 2000 }, (_, i) => song(`s${i}`, 200));
  const started = performance.now();
  assert.ok(pickNext(sec(480), pool));
  const ms = Math.round(performance.now() - started);
  t.diagnostic(`${ms} ms`);
  assert.ok(ms < 1000);
});

test("short playlists still finish, just less exactly", (t) => {
  for (const size of [1, 2, 5, 10, 20]) {
    const r = manyDrives([[0, 1800]], 1800, size);
    t.diagnostic(`${size} songs: ${JSON.stringify(r)}`);
    assert.ok(Math.abs(r.median) <= 180);
  }
});

const STEADY = [[0, 1800]];
const TRAFFIC = [[0, 1800], [900, 1260]]; // 6 min longer
const QUICKER = [[0, 1800], [900, 600]]; // 5 min shorter
const FAVS = ["s3", "s7"];
const favourites = (pool) => ({ last: [pool[3], pool[7]] });

test("favourites come last, whatever the traffic does", (t) => {
  for (const [name, readings, arrival] of [["steady", STEADY, 1800], ["longer", TRAFFIC, 2160], ["shorter", QUICKER, 1500]]) {
    const r = plannedDrives(readings, arrival, favourites);
    const both = r.share((log) => log.slice(-2).join() === FAVS.join());
    const one = r.share((log) => FAVS.includes(log.at(-1)));
    t.diagnostic(`${name}: ${brief(r)} ends on both favourites: ${both}, on at least one: ${one}`);
    // When the drive gets shorter there isn't always time for both.
    assert.ok(name === "shorter" ? one >= 0.95 : both >= 0.99, `${name}: ${both}, ${one}`);
    // The last favourite may end late, so up to one song when the drive gets shorter.
    assert.ok(neverEarly(r) && (name === "shorter" ? r.max <= 300 : r.p90 <= 60), `${name}: ${brief(r)}`);
  }
});

test("a delay during the favourites is filled before the last one", (t) => {
  // 4 more minutes appear with about 6 left, when the first favourite is on or due.
  const r = plannedDrives([[0, 1800], [1450, 590]], 2040, favourites);
  const lastOne = r.share((log) => log.at(-1) === "s7");
  t.diagnostic(`${brief(r)} last favourite at the end: ${lastOne}`);
  assert.ok(lastOne >= 0.8, String(lastOne));
});

test("too many favourites: fits what it can and plays nothing else instead", (t) => {
  const r = plannedDrives([[0, 900]], 900, (pool) => ({ last: pool.slice(0, 10) }));
  const favs = r.share((log) => log.filter((u) => Number(u.slice(1)) < 10).length >= 2);
  t.diagnostic(`${brief(r)} at least two favourites: ${favs}`);
  const inOrder = r.share((log) => log.every((u, i) => u === `s${i}`));
  assert.ok(favs >= 0.95 && inOrder === 1 && neverEarly(r) && r.max <= 300, brief(r));
});

test("in order: follows the playlist from the chosen song all the way", (t) => {
  const r = plannedDrives(STEADY, 1800, (pool) => ({ first: pool.slice(20) }));
  const inOrder = r.share((log) => log.every((u, i) => u === `s${20 + i}`));
  t.diagnostic(`${brief(r)} all in order: ${inOrder}`);
  assert.equal(inOrder, 1);
  assert.ok(neverEarly(r) && r.max <= 300, brief(r)); // at most the last song late
});

test("picked songs play in the order picked, before the favourites", () => {
  const r = plannedDrives(STEADY, 1800, (pool) => ({ first: [pool[9], pool[2]], ...favourites(pool) }));
  assert.equal(r.share((log) => log.slice(0, 2).join() === "s9,s2"), 1);
  assert.ok(r.share((log) => log.slice(-2).join() === FAVS.join()) >= 0.99);
});

test("a playlist of only favourites still fills the drive", () => {
  const pool = [song("a", 200), song("b", 200)];
  const plan = { first: [], last: pool };
  assert.equal(pickNext(sec(900), pool, [], undefined, plan)?.uri, "a");
  assert.equal(pickNext(sec(600), pool, ["a", "b"], undefined, plan)?.uri, "a");
});

test("choosing favourites in a 2000-song playlist is still quick", (t) => {
  const pool = Array.from({ length: 2000 }, (_, i) => song(`s${i}`, 200));
  const plan = { first: pool.slice(100), last: pool.slice(0, 40) };
  let worst = 0;
  for (const gap of [30, 130, 290, 330, 480, 499, 501, 700, 8300]) {
    const started = performance.now();
    pickNext(sec(gap), pool, [], Math.random, plan);
    worst = Math.max(worst, performance.now() - started);
  }
  t.diagnostic(`slowest ${Math.round(worst)} ms`);
  assert.ok(worst < 1000);
});
