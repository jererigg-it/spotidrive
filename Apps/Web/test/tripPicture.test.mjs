// Run with: npm run test:google
// The app's picture of the trip: which song gets which stretch of road, and where
// the labels go.
import { test } from "node:test";
import assert from "node:assert/strict";
import { songStretches } from "../../Android/src/lib/songStretches.ts";
import { makeRoad, placeLabels } from "../../Android/src/pictures/roadShape.ts";

const min = (m) => m * 60_000;
const kinds = (stretches) => stretches.map((s) => s.kind);
const next = { name: "Slow Lane", ms: min(3) };
const favourites = [{ name: "Two More Blocks", ms: min(3) }, { name: "Porch Light", ms: min(4) }];

/** Every stretch starts where the one before ended, and nothing leaves the road. */
function checkJoined(stretches) {
  let at = 0;
  for (const s of stretches) {
    assert.ok(Math.abs(s.from - at) < 1e-9 && s.to > s.from && s.to <= 1, JSON.stringify(s));
    at = s.to;
  }
}

test("the trip from the drawing: now, next, still choosing, then the favourites to the end", () => {
  const s = songStretches({ tripMs: min(18), nowMs: min(2), next, favourites });
  assert.deepEqual(kinds(s), ["now", "next", "choosing", "favourite", "favourite"]);
  assert.equal(s[2].ms, min(6));
  assert.equal(s.at(-1).name, "Porch Light");
  assert.equal(s.at(-1).to, 1);
  checkJoined(s);
});

test("no estimate, or already there: a bare road", () => {
  assert.deepEqual(songStretches({ tripMs: null, nowMs: min(2), next, favourites }), []);
  assert.deepEqual(songStretches({ tripMs: 0, nowMs: min(2), next, favourites }), []);
});

test("no favourites: open road to the end, and no last song", () => {
  const s = songStretches({ tripMs: min(18), nowMs: min(2), next: null, favourites: [] });
  assert.deepEqual(kinds(s), ["now", "choosing"]);
  assert.equal(s.at(-1).to, 1);
});

test("songs that run past the arrival stop at the tower", () => {
  for (const trip of [0.5, 1, 3, 5, 6, 8, 11]) {
    const s = songStretches({ tripMs: min(trip), nowMs: min(2), next, favourites });
    checkJoined(s);
    assert.equal(s.at(-1).to, 1, `${trip} min`);
  }
  assert.deepEqual(kinds(songStretches({ tripMs: min(1), nowMs: min(2), next, favourites })), ["now"]);
});

test("a few seconds left over go to the last favourite, not to a sliver of road", () => {
  const s = songStretches({ tripMs: min(12) + 10_000, nowMs: min(2), next, favourites });
  assert.deepEqual(kinds(s), ["now", "next", "favourite", "favourite"]);
  assert.equal(s.at(-1).to, 1);
});

test("odd times from the server don't break the picture", () => {
  checkJoined(songStretches({ tripMs: min(10), nowMs: -5000, next: { name: "x", ms: 0 }, favourites }));
});

const road = makeRoad(
  [[206, 800, 206, 740, 206, 690, 206, 650], [206, 650, 206, 570, 306, 598, 306, 524], [306, 524, 306, 450, 80, 496, 92, 400], [92, 400, 104, 336, 262, 372, 264, 306]],
  86, 24,
);

test("the road is exactly in the middle of the screen where the car sits", () => {
  for (let f = 0; f < 0.2; f += 0.01) {
    const p = road.at(f);
    if (p.y >= 650) assert.ok(Math.abs(p.x - 206) < 0.001, `${p.x}`);
  }
});

test("a stretch of road is a closed shape, and an empty one draws nothing", () => {
  assert.match(road.strip(0.2, 0.4, 0.74), /^M[\d.\- L]+Z$/);
  assert.equal(road.strip(0.4, 0.4, 0.74), "");
  assert.doesNotMatch(road.strip(0, 1, 1), /NaN/);
});

test("the trip from the drawing has room for all three labels", () => {
  const wanted = songStretches({ tripMs: min(18), nowMs: min(2.2), next, favourites })
    .filter((s) => s.kind === "next" || s.kind === "choosing" || s.to === 1)
    .map((s) => ({ ...s, from: 0.12 + s.from * 0.88, to: 0.12 + s.to * 0.88, width: 150, height: 53 }));
  const placed = placeLabels(road, wanted, [{ x: 172, y: 630, width: 68, height: 60 }], { x: 8, y: 180, width: 396, height: 510 });
  assert.equal(placed.length, 3);
});

test("labels stay on the screen, and off the road, the car and each other", () => {
  const area = { x: 8, y: 180, width: 396, height: 510 };
  const car = { x: 172, y: 630, width: 68, height: 60 };
  let shown = 0;
  for (let trip = 1; trip <= 90; trip++) {
    const wanted = songStretches({ tripMs: min(trip), nowMs: min(2), next, favourites })
      .filter((s) => s.kind !== "now")
      .map((s) => ({ ...s, from: 0.12 + s.from * 0.88, to: 0.12 + s.to * 0.88, width: 130, height: 53 }));
    const placed = placeLabels(road, wanted, [car], area);
    shown += placed.length;
    for (const [i, a] of placed.entries()) {
      assert.ok(a.x >= 8 && a.x + a.width <= 404 && a.y >= 180 && a.y + a.height <= 690, `${trip} min: off the screen`);
      for (const b of [car, ...placed.slice(i + 1)]) {
        assert.ok(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height, `${trip} min: labels overlap`);
      }
      for (let f = 0; f <= 1; f += 0.005) {
        const p = road.at(f);
        assert.ok(!(p.x > a.x && p.x < a.x + a.width && p.y > a.y && p.y < a.y + a.height), `${trip} min: covers the road`);
      }
    }
  }
  assert.ok(shown > 90, `only ${shown} labels found a place`);
});
