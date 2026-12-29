// Run with: npm run test:google
// Whole drives with a pretend Spotify, a pretend Google and a pretend clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ENDINGS, addSong, changeEnding, describeEnding, endingOf, newState, songsLeft, step } from "../src/app/drive/util/djSteps.ts";
import { pickNext } from "../src/app/drive/util/songPicker.ts";

const sec = (s) => s * 1000;
const song = (uri, seconds) => ({ uri, name: uri, duration_ms: sec(seconds) });
const pool = Array.from({ length: 40 }, (_, i) => song(`p${i}`, 150 + ((i * 37) % 140)));

/** Spotify plays the queue first, then carries on with its own songs. */
function world({ driveSecs, readings, arrivalSeenAfter = 0, firstSong = 100, overlap = 0 }) {
  const w = {
    now: 0, queue: [], log: [], events: [], paused: false, spotifyCalls: 0, own: 0,
    current: { ...song("own0", firstSong), startedAt: 0 },
  };
  w.advance = (ms) => {
    w.now += ms;
    if (w.paused) return;
    while (w.now >= w.current.startedAt + w.current.duration_ms - sec(overlap)) {
      const at = w.current.startedAt + w.current.duration_ms - sec(overlap);
      w.current = { ...(w.queue.shift() ?? song(`own${++w.own}`, 200)), startedAt: at };
      w.log.push({ uri: w.current.uri, at });
    }
  };
  w.deps = {
    playing: async () => {
      w.spotifyCalls++;
      return {
        isPlaying: !w.paused,
        song: { uri: w.current.uri, leftMs: w.current.startedAt + w.current.duration_ms - w.now, playedMs: w.now - w.current.startedAt },
      };
    },
    drive: async () => {
      if (w.now >= sec(driveSecs + arrivalSeenAfter)) return { arrived: true, remainingMs: 0, arrivedAt: sec(driveSecs) };
      const [at, left] = (readings ?? [[0, driveSecs]]).filter(([t]) => sec(t) <= w.now).at(-1);
      return { arrived: false, remainingMs: left === null ? null : Math.max(0, sec(left) - (w.now - sec(at))) };
    },
    queue: async (uri) => { w.queue.push(pool.find((s) => s.uri === uri)); },
    pause: async () => { w.paused = true; w.pausedAt = w.now; },
    pick: (gapMs, songs, played, plan) => pickNext(gapMs, songs, played, Math.random, plan),
    now: () => w.now,
    log: (e) => { w.events.push(e); },
  };
  return w;
}

async function run(w, state = newState(pool)) {
  for (let i = 0; i < 5000; i++) {
    const r = await step(state, w.deps);
    if ("stop" in r) return { reason: r.stop, state };
    assert.ok(r.waitMs >= 0 && Number.isFinite(r.waitMs), `bad wait ${r.waitMs}`);
    w.advance(r.waitMs);
  }
  assert.fail("never stopped");
}

test("a whole drive: only our songs play, then it pauses at the end of one", async (t) => {
  // Google runs 30 s long, so the last song is still on when we arrive.
  const w = world({ driveSecs: 1800, readings: [[0, 1830]] });
  const { reason, state } = await run(w);
  assert.equal(reason, "You've arrived");
  assert.ok(w.paused);
  assert.ok(w.log.every((e) => e.uri.startsWith("p")), "one of Spotify's own songs played");
  assert.equal(new Set(w.log.map((e) => e.uri)).size, w.log.length, "a song repeated");
  assert.equal(w.queue.length, 0, "something was left in the queue");
  assert.equal(state.songsQueued, w.log.length);
  const cut = w.current.startedAt + w.current.duration_ms - w.pausedAt;
  assert.ok(cut >= 0 && cut <= 1000, `paused ${cut} ms before the song ended`);
  t.diagnostic(`paused ${Math.round(w.pausedAt / 1000 - 1800)} s after arriving; ${w.spotifyCalls} checks in 30 min`);
});

test("music ends before arriving: Spotify carries on, then pauses after that song", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1800], [1700, 60]], arrivalSeenAfter: 0 });
  const { reason } = await run(w);
  assert.equal(reason, "You've arrived");
  assert.ok(w.paused);
  assert.ok(w.pausedAt >= sec(1800), "paused while still driving");
});

test("no estimate yet: keeps the music going", async () => {
  const w = world({ driveSecs: 1500, readings: [[0, null], [600, 900]] });
  await run(w);
  assert.ok(w.log.length > 4);
  assert.ok(w.log.filter((e) => e.at < sec(1300)).every((e) => e.uri.startsWith("p")));
});

test("stopping and starting again in the same song doesn't queue twice", async () => {
  const w = world({ driveSecs: 1800, firstSong: 10 });
  const first = newState(pool);
  await step(first, w.deps);
  assert.equal(w.queue.length, 1);
  await step(newState(pool, first), w.deps);
  assert.equal(w.queue.length, 1);
});

test("a timeout while queueing isn't retried, a refusal is", async () => {
  for (const [error, calls] of [[new Error("timeout"), 1], [Object.assign(new Error("no"), { status: 502 }), 2]]) {
    const w = world({ driveSecs: 1800, firstSong: 10 });
    let n = 0;
    w.deps.queue = async () => { n++; throw error; };
    const s = newState(pool);
    await assert.rejects(step(s, w.deps));
    await step(s, w.deps).catch(() => {});
    assert.equal(n, calls);
  }
});

test("a one-song playlist queues once per play", async () => {
  const w = world({ driveSecs: 1800, firstSong: 10 });
  const one = [song("p0", 200)];
  w.deps.queue = async () => { w.queue.push(one[0]); };
  await run(w, newState(one));
  assert.ok(w.log.length >= 8 && w.log.length <= 10, `${w.log.length} plays`);
});

test("waits while paused, and stops when the trip has gone", async () => {
  const w = world({ driveSecs: 1800 });
  w.paused = true;
  assert.ok("waitMs" in (await step(newState(pool), w.deps)));
  w.deps.drive = async () => null;
  assert.deepEqual(await step(newState(pool), w.deps), { stop: "The trip has ended" });
});

test("pressing stop at the last moment queues nothing", async () => {
  const w = world({ driveSecs: 1800, firstSong: 10 });
  await step(newState(pool), w.deps, () => false);
  assert.equal(w.queue.length, 0);
});

/** When the last of our songs really ended, worked out from what was played. */
function realEnd(w) {
  const i = w.log.findLastIndex((e) => e.uri.startsWith("p"));
  return w.log[i + 1]?.at ?? w.log[i].at + pool.find((s) => s.uri === w.log[i].uri).duration_ms;
}

test("log: measures a late ending", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1830]] });
  const { state } = await run(w);
  const { lateMs, cutShort } = endingOf(state);
  assert.equal(cutShort, false);
  assert.ok(lateMs > 0 && Math.abs(lateMs - (realEnd(w) - sec(1800))) < 1000, `${lateMs}`);
  assert.match(describeEnding(state), /after you arrived/);
});

test("log: measures an early ending, even though Spotify played on", async () => {
  const w = world({ driveSecs: 1800 });
  const pick = w.deps.pick;
  w.deps.pick = (...args) => (w.now > sec(1400) ? null : pick(...args)); // ran out of songs
  const { state } = await run(w);
  assert.ok(w.log.at(-1).uri.startsWith("own"), "Spotify should have carried on");
  const { lateMs } = endingOf(state);
  assert.ok(lateMs < 0 && Math.abs(lateMs - (realEnd(w) - sec(1800))) < 1000, `${lateMs}`);
  assert.match(describeEnding(state), /before you arrived/);
});

test("log: finding out late that we've arrived doesn't change the result", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1830]], arrivalSeenAfter: 20 });
  const { state } = await run(w);
  assert.ok(Math.abs(endingOf(state).lateMs - (realEnd(w) - sec(1800))) < 1000);
});

test("log: a last song that was paused doesn't count", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1900]] });
  const state = newState(pool);
  while (w.now < sec(1790)) w.advance((await step(state, w.deps)).waitMs);
  w.paused = true;
  w.now = sec(1801);
  await run(w, state);
  assert.equal(endingOf(state).cutShort, true);
});

test("log: no result if the drive never finished", async () => {
  const w = world({ driveSecs: 1800, firstSong: 10 });
  const s = newState(pool);
  await step(s, w.deps);
  assert.equal(describeEnding(s), null);
});

test("log: never contains a song name or id", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1740]] });
  await run(w);
  const kinds = new Set(w.events.map((e) => e.kind));
  for (const k of ["song", "queued", "nothing fits", "arrived"]) assert.ok(kinds.has(k), `no "${k}"`);
  const text = JSON.stringify(w.events);
  assert.ok(!/"(uri|name)"/.test(text) && !/"(p|own)\d+"/.test(text));
});

const EARLY = { driveSecs: 1800, skipAt: 1700 }; // our music was skipped before arriving
const LATE = { driveSecs: 1800, readings: [[0, 1830]] }; // still playing on arrival

async function drivenWith(ending, options) {
  const w = world(options);
  if (options.skipAt) skipTo(w, options.skipAt);
  const { reason, state } = await run(w, newState(pool, undefined, ending));
  assert.equal(reason, "You've arrived");
  return { w, state, ownSongs: w.log.filter((e) => e.uri.startsWith("own")).length };
}

test("there are two endings: finish the song then stop, or keep playing", () => {
  assert.deepEqual([...ENDINGS], ["arrive", "continue"]);
});

test("ending 'continue': never pauses, and still measures it", async () => {
  for (const options of [EARLY, LATE]) {
    const { w, state } = await drivenWith("continue", options);
    assert.equal(w.paused, false);
    assert.ok(endingOf(state));
  }
});

test("ending 'arrive': lets Spotify's extra song finish", async () => {
  const { w, ownSongs } = await drivenWith("arrive", EARLY);
  assert.equal(ownSongs, 1);
  assert.ok(w.pausedAt - w.log.at(-1).at > sec(190), "cut the song off");
});

test("every ending survives not hearing about the arrival for 25 s", async () => {
  for (const ending of ENDINGS) {
    for (const options of [EARLY, LATE]) {
      const { state } = await drivenWith(ending, { ...options, arrivalSeenAfter: 25 });
      assert.ok(endingOf(state), ending);
    }
  }
});

test("a song Spotify plays under another id is still recognised", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1830]] });
  const asReported = w.deps.playing;
  w.deps.playing = async () => {
    const p = await asReported();
    p.song.name = p.song.uri;
    if (p.song.uri.startsWith("p")) p.song.uri = "copy-of-" + p.song.uri;
    return p;
  };
  const { state } = await run(w);
  const songs = w.events.filter((e) => e.kind === "song");
  assert.ok(songs.length > 4 && songs.slice(1).every((e) => e.ours), "didn't know its own songs");
  assert.equal(new Set(w.log.map((e) => e.uri)).size, w.log.length, "a song repeated");
  assert.ok(endingOf(state).lateMs >= 0 && !endingOf(state).cutShort);
});

test("crossfade: learned from the song changes, so the ending isn't early", async () => {
  for (const overlap of [0, 5, 12]) {
    const w = world({ driveSecs: 1800, overlap });
    const { reason, state } = await run(w, newState(pool, undefined, "arrive"));
    assert.equal(reason, "You've arrived");
    const { lateMs, cutShort } = endingOf(state);
    const which = `${overlap} s: ${lateMs}`;
    assert.ok(lateMs >= 0 && lateMs <= sec(60) && !cutShort, which);
    // Arriving in the last few seconds of our song is noticed too late to stop
    // Spotify starting another, so that one plays to its end instead.
    if (lateMs <= sec(6)) continue;
    assert.ok(w.log.every((e) => e.uri.startsWith("p")), `heard Spotify's own song: ${which}`);
    assert.ok(Math.abs(w.pausedAt - sec(1800) - lateMs) <= 2_000, `paused at the wrong time: ${which}`);
  }
});

test("crossfade: a skip isn't mistaken for one, and it's remembered for next time", async () => {
  const w = world({ driveSecs: 1800, overlap: 8, firstSong: 60 });
  const s = newState(pool);
  while (s.overlaps.length < 2) w.advance((await step(s, w.deps)).waitMs);
  assert.deepEqual(s.overlaps, [8000, 8000]);
  w.current = { ...song("own9", 200), startedAt: w.now };
  await step(s, w.deps);
  assert.deepEqual(s.overlaps, [8000, 8000]);
  assert.deepEqual(newState(pool, s).overlaps, [8000, 8000]);
});

const TWO = { first: [], last: [pool[4], pool[9]] };

test("favourites: a whole drive ends on them, and not early", async () => {
  const w = world({ driveSecs: 1800, readings: [[0, 1500], [600, 1200]] });
  const { state } = await run(w, newState(pool, undefined, "arrive", TWO));
  const ours = w.log.map((e) => e.uri).filter((u) => u.startsWith("p"));
  assert.deepEqual(ours.slice(-2), ["p4", "p9"]);
  const { lateMs, cutShort } = endingOf(state);
  assert.ok(lateMs >= 0 && lateMs <= sec(60) && !cutShort, `${lateMs}`);
  assert.equal(w.events.filter((e) => e.kind === "queued" && e.favourite).length, 2);
});

test("a chosen song heard earlier plays again, unless it's on now or queued", () => {
  const before = newState(pool);
  before.played = ["p4", "p1", "p9", "p2"];
  assert.deepEqual(newState(pool, before, "arrive", TWO).played, ["p1", "p9", "p2"]);
  assert.deepEqual(newState(pool, before).played, before.played);
});

test("log: measures the gap between songs, but not a skip", async () => {
  const w = world({ driveSecs: 1800, firstSong: 60 });
  const s = newState(pool);
  while (w.log.length < 1 || w.events.filter((e) => e.kind === "song").length < 2) {
    w.advance((await step(s, w.deps)).waitMs);
  }
  const [first, second] = w.events.filter((e) => e.kind === "song");
  assert.equal(first.gapMs, undefined);
  assert.equal(second.gapMs, 0);
  w.current = { ...song("own9", 200), startedAt: w.now }; // skipped
  await step(s, w.deps);
  assert.equal(w.events.filter((e) => e.kind === "song").at(-1).gapMs, undefined);
});

const PICKED = { first: [pool[3], pool[7]], last: [] };

test("the first song is queued at once, so an early skip lands on it", async () => {
  const w = world({ driveSecs: 1800, firstSong: 200 });
  const s = newState(pool, undefined, "arrive", PICKED);
  await step(s, w.deps);
  assert.deepEqual(w.queue.map((q) => q.uri), ["p3"]);
  w.now += sec(20);
  w.current = { ...w.queue.shift(), startedAt: w.now }; // skipped
  await step(s, w.deps);
  assert.ok(s.current.ours, "the skip didn't land on our song");
  assert.equal(w.queue.length, 0, "only the first song is queued early");
});

test("the first song waits until there's a trip time to budget with", async () => {
  const w = world({ driveSecs: 1800, firstSong: 300, readings: [[0, null], [45, 1755]] });
  const s = newState(pool, undefined, "arrive", PICKED);
  w.advance((await step(s, w.deps)).waitMs);
  assert.equal(w.queue.length, 0);
  while (w.queue.length === 0 && w.now < sec(250)) w.advance((await step(s, w.deps)).waitMs);
  assert.ok(w.now <= sec(90), `queued after ${w.now / 1000} s`);
  assert.deepEqual(w.queue.map((q) => q.uri), ["p3"]);
});

test("nothing fits at the start: decides again near the end of the song", async () => {
  const w = world({ driveSecs: 1800, firstSong: 300, readings: [[0, 200], [100, 1700]] });
  const s = newState(pool, undefined, "arrive", PICKED);
  w.advance((await step(s, w.deps)).waitMs);
  assert.equal(w.queue.length, 0);
  assert.equal(s.note, "Playing");
  assert.ok(!w.events.some((e) => e.kind === "nothing fits"));
  while (w.queue.length === 0 && w.now < sec(300)) w.advance((await step(s, w.deps)).waitMs);
  assert.ok(w.now >= sec(255) && w.queue.length === 1);
});

// ---- Songs the user adds themselves ------------------------------------------

/** Drives with `count` songs added by hand about 200 s in. */
async function drivenWithAdded(count, options, state = newState(pool)) {
  const w = world(options);
  const mine = Array.from({ length: count }, (_, i) => song(`mine${i}`, 210));
  let added = false;
  for (let i = 0; i < 5000; i++) {
    const r = await step(state, w.deps);
    if ("stop" in r) return { w, state, reason: r.stop };
    w.advance(r.waitMs);
    if (!added && w.now > sec(200)) {
      added = true;
      for (const s of mine) {
        w.queue.push(s);
        addSong(state, s);
      }
    }
  }
  assert.fail("never stopped");
}

test("added songs: they play, and the drive still ends on time", async () => {
  for (const driveSecs of [900, 1800]) {
    for (const count of [1, 2]) {
      const { w, state, reason } = await drivenWithAdded(count, { driveSecs });
      const which = `${count} in ${driveSecs} s`;
      assert.equal(reason, "You've arrived");
      assert.equal(w.log.filter((e) => e.uri.startsWith("mine")).length, count, `${which}: not all played`);
      assert.equal(w.queue.length, 0, `${which}: something was left in the queue`);
      const { lateMs, cutShort } = endingOf(state);
      assert.ok(lateMs >= 0 && lateMs <= sec(60) && !cutShort, `${which}: ended ${lateMs} ms late`);
    }
  }
});

test("added songs: ending on one counts as our music ending", async () => {
  // It starts 250-390 s in, whichever song was picked, so it's always the one on at 440 s.
  const { w, state } = await drivenWithAdded(1, { driveSecs: 440 });
  const mine = w.log.find((e) => e.uri === "mine0");
  assert.equal(w.log.at(-1).uri, "mine0");
  assert.equal(endingOf(state).lateMs, mine.at + sec(210) - sec(440));
});

test("added songs: one that was skipped past doesn't hold up the DJ", async () => {
  const w = world({ driveSecs: 1800 });
  const s = newState(pool);
  w.advance((await step(s, w.deps)).waitMs);
  addSong(s, song("mine0", 210)); // Spotify played it and moved on between two looks
  w.queue = [];
  w.current = { ...song("own7", 200), startedAt: w.now };
  while (w.queue.length === 0 && w.now < sec(400)) w.advance((await step(s, w.deps)).waitMs);
  assert.ok(w.queue[0]?.uri.startsWith("p"), "never queued again");
});

test("added songs: known even if Spotify plays them under another id", async () => {
  const w = world({ driveSecs: 1800, firstSong: 60 });
  const s = newState(pool);
  const mine = song("mine0", 210);
  w.queue.push(mine);
  addSong(s, mine);
  await step(s, w.deps);
  assert.equal(w.queue.length, 1, "queued one of its own on top");
  const asReported = w.deps.playing;
  w.deps.playing = async () => {
    const p = await asReported();
    if (p.song.uri === "mine0") Object.assign(p.song, { uri: "copy", name: "mine0" });
    return p;
  };
  w.advance(sec(61));
  await step(s, w.deps);
  assert.deepEqual(s.added, []);
  assert.ok(s.current.ours);
});

// ---- Making sure it really stops ----------------------------------------------

/** At this time the listener skips past our song, to one of Spotify's own. */
function skipTo(w, atSecs) {
  const advance = w.advance;
  let skipped = false;
  w.advance = (ms) => {
    advance(ms);
    if (skipped || w.now < sec(atSecs)) return;
    skipped = true;
    w.queue = [];
    w.current = { ...song("own-skip", 200), startedAt: w.now };
    w.log.push({ uri: "own-skip", at: w.now });
  };
}

/** Spotify says nothing is playing for `secs` once our last song is over. */
async function drivenWithSilence(secs, ending, { really = false } = {}) {
  const w = world({ driveSecs: 1800 });
  skipTo(w, 1700); // so our music is over before arriving
  const asReported = w.deps.playing;
  let from = null;
  w.deps.playing = async () => {
    const p = await asReported();
    if (w.now > sec(600) && p.song.uri.startsWith("own")) from ??= w.now;
    if (from === null || w.now - from >= sec(secs)) return p;
    if (really) w.paused = true;
    return null;
  };
  const { state, reason } = await run(w, newState(pool, undefined, ending));
  assert.equal(reason, "You've arrived");
  assert.ok(from !== null && from < sec(1800), "there was no silence before arriving");
  return { w, state };
}

test("arriving during a false silence: Spotify still gets paused", async () => {
  // First real drive: Spotify said nothing was playing, then played on for good.
  for (const secs of [15, 45, 90]) {
    const { w } = await drivenWithSilence(secs, "arrive");
    assert.ok(w.pausedAt > sec(1800), `${secs} s of silence: never paused`);
    assert.ok(w.pausedAt - w.log.at(-1).at > sec(190), "cut the song off");
  }
});

test("arriving when the music really has stopped: gives up after two minutes", async () => {
  const { w } = await drivenWithSilence(Infinity, "arrive", { really: true });
  assert.equal(w.pausedAt, undefined);
  assert.ok(w.now >= sec(1920) && w.now <= sec(1950), `stopped at ${w.now / 1000 - 1800} s`);
});

test("arriving in silence with 'continue': nothing to stop, so it's done", async () => {
  const { w } = await drivenWithSilence(Infinity, "continue");
  assert.ok(w.now <= sec(1830));
  assert.equal(w.paused, false);
});

test("log: a silence is written once, and again when it ends", async () => {
  const { w } = await drivenWithSilence(45, "arrive");
  const silent = w.events.filter((e) => e.kind === "not playing");
  const back = w.events.filter((e) => e.kind === "playing again");
  assert.deepEqual(silent.map((e) => e.reported), ["nothing"]);
  assert.equal(back.length, 1);
  assert.ok(back[0].afterMs >= sec(45) && back[0].afterMs <= sec(70), `${back[0].afterMs}`);
});

test("a new trip right after arriving in silence doesn't inherit the old music", async () => {
  const w = world({ driveSecs: 1800 });
  const s = newState(pool);
  while (w.now < sec(1790)) w.advance((await step(s, w.deps)).waitMs);
  w.paused = true;
  w.now = sec(1801);
  assert.ok("waitMs" in (await step(s, w.deps)), "gave up at once");
  const queued = w.queue.length;
  w.paused = false;
  w.deps.drive = async () => ({ arrived: false, remainingMs: sec(900), tripId: "new" });
  assert.deepEqual(await step(s, w.deps), { stop: "You've arrived" });
  assert.equal(w.queue.length, queued);
});

// ---- Still playing on arrival --------------------------------------------------

test("Maps says 0 but we're not there yet: another of our songs is queued", async () => {
  // First real drive: Maps expected us a minute before we got there.
  for (let i = 0; i < 50; i++) {
    const early = 20 + i * 2;
    const w = world({ driveSecs: 900, readings: [[0, 900 - early]] });
    const { state } = await run(w);
    assert.ok(w.log.every((e) => e.uri.startsWith("p")), `${early} s: one of Spotify's own played`);
    assert.ok(endingOf(state).lateMs >= 0, `${early} s: the music ended early`);
    assert.ok(w.paused);
  }
});

test("Maps was right: no extra song is queued after arriving", async () => {
  const w = world({ driveSecs: 900 });
  await run(w);
  assert.equal(w.queue.length, 0);
});

// ---- What the app draws ------------------------------------------------------------

test("the songs still to come: the next one, then the favourites that haven't played", () => {
  const [a, b, c] = [song("a", 180), song("b", 200), song("c", 240)];
  const s = newState([a, b, c], undefined, "arrive", { first: [], last: [a, b, c] });
  assert.deepEqual(songsLeft(s), {
    nextMs: null,
    favouritesLeft: [{ name: "a", ms: sec(180) }, { name: "b", ms: sec(200) }, { name: "c", ms: sec(240) }],
  });
  s.played.push("a"); // on now
  s.played.push("b"); // queued
  s.next = b;
  assert.deepEqual(songsLeft(s), { nextMs: sec(200), favouritesLeft: [{ name: "c", ms: sec(240) }] });
});

test("a song the user added counts as the next one", () => {
  const s = newState(pool);
  addSong(s, song("mine", 200));
  assert.equal(songsLeft(s).nextMs, sec(200));
});

test("Keep playing in the last seconds of the last song: it isn't paused after all", async () => {
  const w = world({ driveSecs: 900 });
  const s = newState(pool);
  while (!s.pauseNext) w.advance((await step(s, w.deps)).waitMs);
  // The very last moment: the next look would have paused it.
  changeEnding(s, "continue");
  assert.deepEqual(await step(s, w.deps), { stop: "You've arrived" });
  assert.equal(w.paused, false);
});
