// Run with: npm run test:google
// The app's preview of what fits has to follow the same rule as the DJ:
// a song fits if it starts before arriving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planPreview } from "../../Android/src/lib/planPreview.ts";

const sec = (s) => s * 1000;
const songs = ["a", "b", "c", "d"].map((uri) => ({ uri, duration_ms: sec(200) }));
const none = { mode: "pick", start: null, picks: [], favourites: [], roomMs: null };
const roles = (choice) => Object.fromEntries(planPreview(songs, { ...none, ...choice }).roles);

test("picked songs fit if they start before arriving", () => {
  assert.deepEqual(roles({ picks: ["a", "b", "c"], roomMs: sec(250) }), { a: "chosen", b: "chosen", c: "left out" });
});

test("the last favourite may end late, and chosen songs leave room for it to start", () => {
  assert.deepEqual(roles({ mode: "shuffle", favourites: ["a", "b", "c"], roomMs: sec(250) }), { a: "favourite", b: "favourite", c: "left out" });
  assert.deepEqual(roles({ picks: ["a", "b"], favourites: ["c"], roomMs: sec(250) }), { c: "favourite", a: "chosen", b: "left out" });
});

test("in order highlights up to the song that's on when you arrive", () => {
  assert.deepEqual(roles({ mode: "order", start: "b", roomMs: sec(250) }), { b: "chosen", c: "chosen" });
});

test("without a trip time, everything fits", () => {
  assert.deepEqual(roles({ picks: ["a", "d"] }), { a: "chosen", d: "chosen" });
});
