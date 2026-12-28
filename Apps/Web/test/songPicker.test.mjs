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

const LEAD = 20; // choose the next song this many seconds before the current one ends

/**
 * Plays a whole drive. `readings` is [seconds since start, seconds remaining].
 * Returns how many seconds after arrival the music ended (negative = early).
 */
function drive(readings, arrival, pool, random) {
  let end = 20 + random() * 200; // when the song already playing finishes
  const played = [];
  for (;;) {
    const now = Math.max(0, end - LEAD);
    const [at, left] = readings.filter(([t]) => t <= now).at(-1);
    const remaining = Math.max(0, left - (now - at));
    const next = pickNext(sec(remaining - (end - now)), pool, played, random);
    if (!next) return end - arrival;
    played.push(next.uri);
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

test("steady 30 min drive: ends within 15 s of arriving", (t) => {
  const r = manyDrives([[0, 1800]], 1800);
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.p10 >= -15 && r.p90 <= 15, JSON.stringify(r));
});

test("traffic adds 6 min halfway: still ends within 15 s of arriving", (t) => {
  const r = manyDrives([[0, 1800], [900, 1260]], 2160);
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.p10 >= -15 && r.p90 <= 15, JSON.stringify(r));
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
